<?php

namespace Samuell\ContentEditor\Http\Controllers;

use Exception;
use Illuminate\Routing\Controller;
use Input;
use Media\Classes\MediaLibrary;
use Response;
use Samuell\ContentEditor\Models\Settings;

/**
 * MediaController
 *
 * List Media Library folders and images for the content editor image dialog
 */
class MediaController extends Controller
{
    public function list()
    {
        try {
            $mediaLibrary = MediaLibrary::instance();
            $requestedFolder = Input::get('folder');

            if ($requestedFolder !== null && $requestedFolder !== '') {
                $path = MediaLibrary::validatePath((string) $requestedFolder);
            } else {
                $defaultFolder = (string) Settings::get('image_folder', 'contenteditor');
                $validatedDefault = MediaLibrary::validatePath($defaultFolder);
                $path = $mediaLibrary->folderExists($validatedDefault) ? $validatedDefault : '/';
            }

            $items = $mediaLibrary->listFolderContents($path, 'title', null, false);

            $folders = [];
            $files = [];

            foreach ($items as $item) {
                if ($item->type === 'folder') {
                    $folders[] = [
                        'name' => basename($item->path),
                        'path' => $item->path,
                    ];
                } elseif (
                    $item->type === 'file'
                    && ($item->getFileType() === 'image' || strtolower(pathinfo($item->path, PATHINFO_EXTENSION)) === 'svg')
                ) {
                    $files[] = [
                        'name' => basename($item->path),
                        'path' => $item->path,
                        'url' => $item->publicUrl,
                    ];
                }
            }

            $parent = null;
            if ($path !== '/') {
                $parentDir = dirname($path);
                if ($parentDir === '\\' || $parentDir === '.') {
                    $parentDir = '/';
                }
                $parent = $parentDir;
            }

            return Response::json([
                'folder' => $path,
                'parent' => $parent,
                'folders' => $folders,
                'files' => $files,
            ]);
        } catch (Exception $ex) {
            return Response::json([
                'error' => $ex->getMessage(),
            ], 400);
        }
    }
}
