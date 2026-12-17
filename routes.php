<?php

use Samuell\ContentEditor\Http\Controllers\AdditionalStylesController;
use Samuell\ContentEditor\Http\Controllers\ImageController;
use Samuell\ContentEditor\Http\Controllers\MediaController;
use Samuell\ContentEditor\Http\Middleware\EditorPermissionsMiddleware;

Route::group(['prefix' => 'contenteditor'], function () {

    Route::middleware(['web', EditorPermissionsMiddleware::class])
        ->group(function () {
            Route::post('image/upload', [ImageController::class, 'upload']);
            Route::post('image/save', [ImageController::class, 'save']);
            Route::post('image/rotate', [ImageController::class, 'rotate']);
            Route::get('media/list', [MediaController::class, 'list']);
        });

    // Additional styles route
    Route::get('styles', [AdditionalStylesController::class, 'render']);
});
