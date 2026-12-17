<?php

namespace Samuell\ContentEditor\Http\Controllers;

use ApplicationException;
use Exception;
use File;
use Illuminate\Routing\Controller;
use Input;
use Lang;
use Media\Classes\MediaLibrary;
use October\Rain\Filesystem\Definitions as FileDefinitions;
use October\Rain\Resize\Resizer;
use Response;
use Samuell\ContentEditor\Models\Settings;
use SystemException;

/**
 * ImageController
 *
 * Handle content editor image upload
 */
class ImageController extends Controller
{
    public function upload()
    {
        try {
            if (!Input::hasFile('image')) {
                throw new ApplicationException('File missing from request');
            }

            $uploadedFile = Input::file('image');
            $fileName = $uploadedFile->getClientOriginalName();

            /*
             * Convert uppcare case file extensions to lower case
             */
            $extension = strtolower($uploadedFile->getClientOriginalExtension());
            $fileName = File::name($fileName) . '.' . $extension;

            /*
             * File name contains non-latin characters, attempt to slug the value
             */
            if (!$this->validateFileName($fileName)) {
                $fileNameClean = $this->cleanFileName(File::name($fileName));
                $fileName = $fileNameClean . '.' . $extension;
            }

            if (!$uploadedFile->isValid()) {
                throw new ApplicationException($uploadedFile->getErrorMessage());
            }

            if (!$this->validateFileType($fileName)) {
                throw new ApplicationException(Lang::get('backend::lang.media.type_blocked'));
            }

            $folder = Input::get('folder');
            $path = ($folder !== null && $folder !== '')
                ? $folder
                : Settings::get('image_folder', 'contenteditor');
            $path = MediaLibrary::validatePath($path);
            $targetPath = rtrim($path, '/') . '/' . $fileName;

            $realPath = empty(trim($uploadedFile->getRealPath()))
                ? $uploadedFile->getPath() . DIRECTORY_SEPARATOR . $uploadedFile->getFileName()
                : $uploadedFile->getRealPath();

            MediaLibrary::instance()->put(
                $targetPath,
                File::get($realPath)
            );

            list($width, $height) = getimagesize($uploadedFile);

            return Response::json([
                'url' => MediaLibrary::instance()->getPathUrl($targetPath),
                'filePath' => $targetPath,
                'filename' => $fileName,
                'size' => [
                    $width,
                    $height
                ]
            ]);
        } catch (Exception $ex) {
            throw new ApplicationException($ex);
        }
    }

    public function save()
    {
        $url = post('url');
        $crop = post('crop');
        $width = post('width');
        $height = post('height');
        $filePath = MediaLibrary::validatePath(post('filePath'));
        $mediaPathPrefix = config('cms.storage.media.path', config('filesystems.disks.media.url'));
        $relativeFilePath = $mediaPathPrefix . $filePath;

        if ($crop && $crop != '0,0,1,1') {
            $crop = explode(',', $crop);

            $file = MediaLibrary::instance()->get($filePath);
            $tempFilePath = temp_path() . $filePath;
            File::makeDirectory(dirname($tempFilePath), 0777, true, true);

            if (!File::put($tempFilePath, $file)) {
                throw new SystemException('Error saving remote file to a temporary location.');
            }

            $width = floor(post('width') * $crop[3] - post('width') * $crop[1]);
            $height = floor(post('height') * $crop[2] - post('height') * $crop[0]);

            Resizer::open($tempFilePath)
                ->crop(
                    floor(post('width') * $crop[1]),
                    floor(post('height') * $crop[0]),
                    $width,
                    $height
                )
                ->save($tempFilePath, 100);

            $pathParts = pathinfo($filePath);
            $dirPrefix = rtrim($pathParts['dirname'], '/\\');
            $newFilePath = $dirPrefix . '/' . $pathParts['filename'] . '-c.' . $pathParts['extension'];

            MediaLibrary::instance()->put($newFilePath, file_get_contents($tempFilePath));

            $url = MediaLibrary::instance()->getPathUrl($newFilePath);
            $relativeFilePath = $mediaPathPrefix . $newFilePath;
        }

        return Response::json([
            'url' => $url,
            'filePath' => $relativeFilePath,
            'width' => $width,
            'crop' => post('crop'),
            'alt' => post('alt'),
            'size' => [
                $width,
                $height
            ]
        ]);
    }

    /**
     * Check for blocked / unsafe file extensions
     *
     * @param string
     * @return bool
     */
    protected function validateFileType($name)
    {
        $extension = strtolower(File::extension($name));

        $allowedFileTypes = FileDefinitions::get('imageExtensions');

        if (!in_array($extension, $allowedFileTypes)) {
            return false;
        }

        return true;
    }

    /**
     * Validate a proposed media item file name.
     *
     * @param string
     * @return bool
     */
    protected function validateFileName($name)
    {
        if (!preg_match('/^[\w@\.\s_\-]+$/iu', $name)) {
            return false;
        }

        if (strpos($name, '..') !== false) {
            return false;
        }

        return true;
    }
}
