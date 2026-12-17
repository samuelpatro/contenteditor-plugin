<?php

namespace Samuell\ContentEditor;

use Samuell\ContentEditor\Components\ContentEditor;
use Samuell\ContentEditor\Models\Settings;
use System\Classes\PluginBase;

/**
 * ContentEditor Plugin Information File
 */
class Plugin extends PluginBase
{
    public function pluginDetails(): array
    {
        return [
            'name' => 'samuell.contenteditor::lang.plugin.name',
            'description' => 'samuell.contenteditor::lang.plugin.description',
            'author' => 'Samuell',
            'icon' => 'icon-edit'
        ];
    }

    public function registerComponents(): array
    {
        return [
            ContentEditor::class => 'contenteditor',
        ];
    }

    public function registerSettings(): array
    {
        return [
            'settings' => [
                'label' => 'samuell.contenteditor::lang.settings.label',
                'description' => 'samuell.contenteditor::lang.settings.description',
                'icon' => 'icon-cog',
                'class' => Settings::class,
                'order' => 500,
                'permissions' => ['samuell.contenteditor.access_settings']
            ]
        ];
    }

    public function registerPermissions(): array
    {
        return [
            'samuell.contenteditor.editor' => [
                'tab' => 'samuell.contenteditor::lang.permissions.tab',
                'label' => 'samuell.contenteditor::lang.permissions.editor'
            ],
            'samuell.contenteditor.access_settings' => [
                'tab' => 'samuell.contenteditor::lang.permissions.tab',
                'label' => 'samuell.contenteditor::lang.permissions.access_settings'
            ],
        ];
    }
}
