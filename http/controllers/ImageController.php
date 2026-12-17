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
use October\Rain\Support\Str;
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
            $originalName = $uploadedFile->getClientOriginalName();

            /*
             * Convert uppercase file extensions to lowercase
             */
            $extension = strtolower($uploadedFile->getClientOriginalExtension());
            $baseName = File::name($originalName);
            $fileName = $baseName . '.' . $extension;

            /*
             * File name contains non-latin characters, attempt to slug the value
             */
            if (!$this->validateFileName($fileName)) {
                $fileNameClean = $this->cleanFileName($baseName);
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
                ? (string) $folder
                : (string) Settings::get('image_folder', 'contenteditor');
            $path = MediaLibrary::validatePath($path);

            $realPath = trim((string) $uploadedFile->getRealPath()) === ''
                ? $uploadedFile->getPath() . DIRECTORY_SEPARATOR . $uploadedFile->getFileName()
                : $uploadedFile->getRealPath();

            $imageSize = @getimagesize($realPath);
            if ($imageSize === false) {
                throw new ApplicationException('Uploaded file is not a valid image');
            }

            [$width, $height] = $imageSize;

            $mediaLibrary = MediaLibrary::instance();
            $targetPath = $this->resolveUniqueFilePath($mediaLibrary, $path, $fileName);
            $storedFileName = basename($targetPath);

            $mediaLibrary->put(
                $targetPath,
                File::get($realPath)
            );

            return Response::json([
                'url' => $mediaLibrary->getPathUrl($targetPath),
                'filePath' => $targetPath,
                'filename' => $storedFileName,
                'size' => [
                    $width,
                    $height
                ]
            ]);
        } catch (ApplicationException $ex) {
            throw $ex;
        } catch (Exception $ex) {
            throw new ApplicationException($ex->getMessage(), 0, $ex);
        }
    }

    public function save()
    {
        $url = post('url');
        $crop = post('crop');
        $width = (int) post('width');
        $height = (int) post('height');
        $filePath = MediaLibrary::validatePath((string) post('filePath'));
        $mediaPathPrefix = rtrim(
            (string) config('cms.storage.media.path', config('filesystems.disks.media.url', '/storage/app/media')),
            '/'
        );
        $relativeFilePath = $mediaPathPrefix . $filePath;

        if ($crop && $crop != '0,0,1,1') {
            $cropParts = explode(',', (string) $crop);

            if (count($cropParts) === 4) {
                $file = MediaLibrary::instance()->get($filePath);
                $tempFilePath = temp_path() . $filePath;
                File::makeDirectory(dirname($tempFilePath), 0777, true, true);

                if (!File::put($tempFilePath, $file)) {
                    throw new SystemException('Error saving remote file to a temporary location.');
                }

                try {
                    $origWidth = (float) $width;
                    $origHeight = (float) $height;
                    $cropX = max(0, (int) floor($origWidth * (float) $cropParts[1]));
                    $cropY = max(0, (int) floor($origHeight * (float) $cropParts[0]));
                    $cropWidth = max(1, (int) floor($origWidth * (float) $cropParts[3] - $origWidth * (float) $cropParts[1]));
                    $cropHeight = max(1, (int) floor($origHeight * (float) $cropParts[2] - $origHeight * (float) $cropParts[0]));

                    Resizer::open($tempFilePath)
                        ->resize($cropWidth, $cropHeight, [
                            'mode' => 'crop',
                            'offset' => [$cropX, $cropY],
                            'quality' => 100,
                        ])
                        ->save($tempFilePath);

                    $width = $cropWidth;
                    $height = $cropHeight;

                    $pathParts = pathinfo($filePath);
                    $dirPrefix = rtrim($pathParts['dirname'] ?? '', '/\\');
                    $extension = isset($pathParts['extension']) && $pathParts['extension'] !== ''
                        ? '.' . $pathParts['extension']
                        : '';
                    $newFilePath = $dirPrefix . '/' . $pathParts['filename'] . '-c' . $extension;

                    MediaLibrary::instance()->put($newFilePath, File::get($tempFilePath));

                    $url = MediaLibrary::instance()->getPathUrl($newFilePath);
                    $relativeFilePath = $mediaPathPrefix . $newFilePath;
                } finally {
                    File::delete($tempFilePath);
                }
            }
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
     */
    protected function validateFileType(string $name): bool
    {
        $extension = strtolower(File::extension($name));

        $allowedFileTypes = FileDefinitions::get('imageExtensions');

        return in_array($extension, $allowedFileTypes, true);
    }

    /**
     * Validate a proposed media item file name.
     */
    protected function validateFileName(string $name): bool
    {
        if (!preg_match('/^[\w@\.\s_\-]+$/iu', $name)) {
            return false;
        }

        if (str_contains($name, '..')) {
            return false;
        }

        return true;
    }

    /**
     * Clean a proposed file base name by slugging non-latin or unsafe characters.
     */
    protected function cleanFileName(string $name): string
    {
        $clean = Str::slug($name);

        return $clean !== '' ? $clean : 'image';
    }

    /**
     * Avoid silently overwriting an existing Media Library file on name collision.
     */
    protected function resolveUniqueFilePath(MediaLibrary $mediaLibrary, string $directory, string $fileName): string
    {
        $prefix = rtrim($directory, '/');
        $candidate = $prefix . '/' . $fileName;

        if (!$mediaLibrary->exists($candidate)) {
            return $candidate;
        }

        $base = pathinfo($fileName, PATHINFO_FILENAME);
        $ext = pathinfo($fileName, PATHINFO_EXTENSION);
        $suffix = $ext !== '' ? '.' . $ext : '';
        $counter = 1;

        do {
            $candidate = $prefix . '/' . $base . '-' . $counter . $suffix;
            $counter++;
        } while ($mediaLibrary->exists($candidate));

        return $candidate;
    }
}
