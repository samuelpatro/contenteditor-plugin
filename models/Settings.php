<?php

namespace Samuell\ContentEditor\Models;

use Cache;
use Exception;
use File;
use Lang;
use Less_Parser;
use System\Models\SettingModel;

class Settings extends SettingModel
{
    public $settingsCode = 'samuell_contenteditor_settings';

    public $settingsFields = 'fields.yaml';

    public const CACHE_KEY = 'samuell:contenteditor.additional_styles';
    public const LOCALE_STRUCTURE_SUFFIX = 'suffix';
    public const LOCALE_STRUCTURE_FOLDER = 'folder';

    public function initSettingsData(): void
    {
        $this->additional_styles = File::get(plugins_path() . '/samuell/contenteditor/assets/additional-css.css');
        $this->enabled_buttons = ['bold', 'italic', 'link', 'align-left', 'align-center', 'align-right', 'heading', 'subheading', 'subheading3', 'subheading4', 'subheading5', 'paragraph', 'unordered-list', 'ordered-list', 'table', 'indent', 'unindent', 'line-break', 'image', 'video', 'preformatted'];
        $this->locale_structure = self::LOCALE_STRUCTURE_SUFFIX;
    }

    public function getLocaleStructureOptions(): array
    {
        return [
            self::LOCALE_STRUCTURE_SUFFIX => Lang::get('samuell.contenteditor::lang.settings.locale_structure_suffix'),
            self::LOCALE_STRUCTURE_FOLDER => Lang::get('samuell.contenteditor::lang.settings.locale_structure_folder'),
        ];
    }

    // list of buttons
    public function getEnabledButtonsOptions(): array
    {
        return [
            'bold' => 'Bold (strong)',
            'italic' => 'Italic (em)',
            'link' => 'Link (a)',
            'small' => 'Small (small)',

            'align-left' => 'Align left',
            'align-center' => 'Align center',
            'align-right' => 'Align right',

            'heading' => 'Heading (h1)',
            'subheading' => 'Subheading (h2)',

            'subheading3' => 'Subheading3 (h3)',
            'subheading4' => 'Subheading4 (h4)',
            'subheading5' => 'Subheading5 (h5)',

            'paragraph' => 'Paragraph (p)',
            'unordered-list' => 'Unordered list (ul)',
            'ordered-list' => 'Ordered list (ol)',

            'table' => 'Table',
            'indent' => 'Indent',
            'unindent' => 'Unindent',
            'line-break' => 'Line-break (br)',
            'hr' => 'Horizontal rule (hr)',

            'image' => 'Image upload',
            'video' => 'Video',
            'preformatted' => 'Preformatted (pre)',
        ];
    }

    // list of allowed tags
    public function getAllowedTagsOptions(): array
    {
        return [
            'p',
            'a',
            'img',
            'video',
            'div',
            'table',
            'span',
            'small',
            'ul',
            'ol',
            'li',
            'blockquote',
            'pre',
            'code',

            'h1',
            'h2',
            'h3',
            'h4',
            'h5',
            'h6',

            'b',
            'i',
            'strong',
        ];
    }

    public function clearCache(): void
    {
        parent::clearCache();

        Cache::forget(self::CACHE_KEY);
    }

    public static function renderCss(): string
    {
        if (Cache::has(self::CACHE_KEY)) {
            return (string) Cache::get(self::CACHE_KEY);
        }

        try {
            $customCss = self::compileCss();
            Cache::forever(self::CACHE_KEY, $customCss);
        } catch (Exception $ex) {
            $customCss = '/* ' . $ex->getMessage() . ' */';
        }

        return $customCss;
    }

    public static function compileCss(): string
    {
        $customStyles = (string) self::get('additional_styles', '');
        if (trim($customStyles) === '') {
            return '';
        }

        $parser = new Less_Parser(['compress' => true]);
        $parser->parse($customStyles);

        return $parser->getCss();
    }
}
