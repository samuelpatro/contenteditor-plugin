<?php

namespace Samuell\ContentEditor\Http\Controllers;

use ApplicationException;
use enshrined\svgSanitize\Sanitizer as SvgSanitizer;
use Exception;
use File;
use Illuminate\Routing\Controller;
use Input;
use Intervention\Image\Drivers\Gd\Driver as GdDriver;
use Intervention\Image\ImageManager;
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

            $contents = File::get($realPath);

            if ($extension === 'svg') {
                $contents = $this->sanitizeSvg($contents);
                [$width, $height] = $this->parseSvgDimensions($contents);
            } else {
                $imageSize = @getimagesize($realPath);
                if ($imageSize === false) {
                    throw new ApplicationException('Uploaded file is not a valid image');
                }
                [$width, $height] = $imageSize;
            }

            $mediaLibrary = MediaLibrary::instance();
            $targetPath = $this->resolveUniqueFilePath($mediaLibrary, $path, $fileName);
            $storedFileName = basename($targetPath);

            $mediaLibrary->put(
                $targetPath,
                $contents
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

        $isSvg = strtolower(File::extension($filePath)) === 'svg';

        if (!$isSvg && $crop && $crop != '0,0,1,1') {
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

    public function rotate()
    {
        try {
            $filePath = MediaLibrary::validatePath((string) post('filePath'));
            $direction = strtoupper((string) post('direction'));

            if (!in_array($direction, ['CW', 'CCW'], true)) {
                throw new ApplicationException('Invalid rotation direction');
            }

            if (strtolower(File::extension($filePath)) === 'svg') {
                throw new ApplicationException('SVG images cannot be rotated');
            }

            $mediaLibrary = MediaLibrary::instance();
            $file = $mediaLibrary->get($filePath);
            $tempFilePath = temp_path() . $filePath;
            File::makeDirectory(dirname($tempFilePath), 0777, true, true);

            if (!File::put($tempFilePath, $file)) {
                throw new SystemException('Error saving remote file to a temporary location.');
            }

            try {
                $angle = $direction === 'CCW' ? 90 : -90;
                $manager = new ImageManager(new GdDriver());
                $rotated = $manager->read($tempFilePath)->rotate($angle);
                $rotated->save($tempFilePath);

                $width = $rotated->width();
                $height = $rotated->height();

                $pathParts = pathinfo($filePath);
                $dirPrefix = rtrim($pathParts['dirname'] ?? '', '/\\');
                $baseName = preg_replace('/-r(?:-\d+)?$/', '', $pathParts['filename'] ?? 'image') . '-r';
                $extension = isset($pathParts['extension']) && $pathParts['extension'] !== ''
                    ? '.' . $pathParts['extension']
                    : '';

                $newFilePath = $this->resolveUniqueFilePath(
                    $mediaLibrary,
                    $dirPrefix === '' ? '/' : $dirPrefix,
                    $baseName . $extension
                );

                $mediaLibrary->put($newFilePath, File::get($tempFilePath));

                return Response::json([
                    'url' => $mediaLibrary->getPathUrl($newFilePath),
                    'filePath' => $newFilePath,
                    'size' => [
                        $width,
                        $height,
                    ],
                ]);
            } finally {
                File::delete($tempFilePath);
            }
        } catch (ApplicationException $ex) {
            throw $ex;
        } catch (Exception $ex) {
            throw new ApplicationException($ex->getMessage(), 0, $ex);
        }
    }

    /**
     * Check for blocked / unsafe file extensions
     */
    protected function validateFileType(string $name): bool
    {
        $extension = strtolower(File::extension($name));

        $allowedFileTypes = FileDefinitions::get('imageExtensions');

        if ($extension === 'svg' && class_exists(SvgSanitizer::class)) {
            return true;
        }

        return in_array($extension, $allowedFileTypes, true);
    }

    /**
     * Sanitize SVG markup to prevent XSS before storing in Media Library.
     */
    protected function sanitizeSvg(string $svg): string
    {
        if (!class_exists(SvgSanitizer::class)) {
            throw new ApplicationException('SVG sanitizer is not available');
        }

        $sanitizer = new SvgSanitizer();
        $clean = $sanitizer->sanitize($svg);

        if ($clean === false || trim($clean) === '') {
            throw new ApplicationException('Uploaded file is not a valid SVG image');
        }

        return $clean;
    }

    /**
     * Extract width and height from SVG attributes or viewBox with a safe fallback.
     *
     * @return array{0: int, 1: int}
     */
    protected function parseSvgDimensions(string $svg): array
    {
        $width = 0;
        $height = 0;

        if (preg_match('/<svg\b[^>]*>/i', $svg, $svgTag)) {
            $tag = $svgTag[0];
            if (preg_match('/\bwidth\s*=\s*["\']\s*([0-9]+(?:\.[0-9]+)?)/i', $tag, $wMatch)) {
                $width = (int) round((float) $wMatch[1]);
            }
            if (preg_match('/\bheight\s*=\s*["\']\s*([0-9]+(?:\.[0-9]+)?)/i', $tag, $hMatch)) {
                $height = (int) round((float) $hMatch[1]);
            }
            if (($width <= 0 || $height <= 0) && preg_match('/\bviewBox\s*=\s*["\']\s*[0-9.\-]+\s+[0-9.\-]+\s+([0-9.]+)\s+([0-9.]+)/i', $tag, $vb)) {
                $width = $width > 0 ? $width : (int) round((float) $vb[1]);
                $height = $height > 0 ? $height : (int) round((float) $vb[2]);
            }
        }

        return [
            $width > 0 ? $width : 300,
            $height > 0 ? $height : 150,
        ];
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
