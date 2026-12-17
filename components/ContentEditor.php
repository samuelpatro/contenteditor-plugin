<?php

namespace Samuell\ContentEditor\Components;

use BackendAuth;
use Cache;
use Cms\Classes\ComponentBase;
use Cms\Classes\Content;
use File;
use RainLab\Translate\Classes\Translator;
use Samuell\ContentEditor\Models\Settings;

class ContentEditor extends ComponentBase
{
    public $content;
    public $defaultFile;
    public $file;
    public $fixture;
    public $tools;
    public $class;
    public $placeholder;
    public $buttons;
    public $palettes;
    public $allowEmptyParagraphs;

    public $renderCount;

    protected $defaultProperties;

    public function setProperties($properties)
    {
        if ($this->id !== null && $this->defaultProperties === null) {
            $this->defaultProperties = $this->getProperties();
        }

        parent::setProperties($properties);
    }

    public function componentDetails()
    {
        return [
            'name' => 'Content Editor',
            'description' => 'Edit your front-end content in page.'
        ];
    }

    public function defineProperties()
    {
        return [
            'file' => [
                'title' => 'Content file',
                'description' => 'Content block filename to edit, optional',
                'default' => '',
                'type' => 'dropdown'
            ],
            'fixture' => [
                'title' => 'Content block tag with disabled toolbox',
                'description' => 'Fixed name for content block, useful for inline texts (headers, spans...)',
                'default' => ''
            ],
            'tools' => [
                'title' => 'List of enabled tools',
                'description' => 'List of enabled tools for selected content (for all use *)',
                'default' => ''
            ],
            'class' => [
                'title' => 'CSS classes',
                'description' => 'CSS class or classes that should be applied to the content block when rendered',
                'default' => ''
            ],
            'placeholder' => [
                'title' => 'Placeholder',
                'description' => 'Initial text or HTML used to create the content file if it does not exist yet',
                'default' => ''
            ],
        ];
    }

    public function getFileOptions()
    {
        return Content::sortBy('baseFileName')->lists('baseFileName', 'fileName');
    }

    public function onRun()
    {
        if ($this->checkEditor()) {

            $this->buttons = Settings::get('enabled_buttons');
            $this->palettes = Settings::get('style_palettes');
            $this->allowEmptyParagraphs = (bool) Settings::get('allow_empty_paragraphs', false);

            // put content tools js + css
            $this->addCss('assets/content-tools.min.css');
            $this->addCss('assets/contenteditor.css');
            $this->addJs('assets/content-tools.min.js', ['defer' => true]);
            $this->addJs('assets/contenteditor.js', ['defer' => true]);

            // Add scripts only once per page across all component instances
            if (empty($this->page['contentEditorScriptsLoaded'])) {
                $this->page['contentEditorScriptsLoaded'] = true;
                $this->renderPartial('@scripts.htm');
            }
        }
    }

    public function onRender()
    {
        $renderCount = max((int) $this->renderCount, (int) ($this->page['renderCount'] ?? 0)) + 1;
        $this->renderCount = $this->page['renderCount'] = $renderCount;

        $this->defaultFile = $this->property('file');
        $this->file = $this->setFile($this->property('file'));
        $this->fixture = $this->property('fixture');
        $this->tools = $this->property('tools');
        $this->class = $this->property('class');
        $this->placeholder = $this->property('placeholder');

        try {
            $variables = $this->extractContentVariables();

            if ($this->checkEditor()) {
                // Keep raw {variable} placeholders unrendered in editor mode so saving does not overwrite them
                $this->content = $this->getFile();

                return $this->renderPartial('@default.htm');
            }

            if (!empty($variables)) {
                $content = $this->getFile($variables);
            } else {
                $content = Cache::remember('contenteditor::content-' . $this->file, now()->addHours(24), function () {
                    return $this->getFile();
                });
            }

            return $this->renderPartial('@render.htm', ['content' => $content]);
        } finally {
            if ($this->defaultProperties !== null) {
                parent::setProperties($this->defaultProperties);
            } else {
                $this->setProperty('placeholder', '');
            }
        }
    }

    public function onSave()
    {
        if ($this->checkEditor()) {

            $fileName = post('file');

            if ($load = Content::load($this->getTheme(), $fileName)) {
                $fileContent = $load; // load existed content file
            } else {
                $fileContent = Content::inTheme($this->getTheme()); // create new content file if not exists
            }

            $fileContent->fill([
                'fileName' => $fileName,
                'markup' => post('content')
            ]);

            $fileContent->save();

            // Clear cache if file was changed
            Cache::forget('contenteditor::content-' . $fileName);
        }
    }

    public function getFile($variables = [])
    {
        if (Content::load($this->getTheme(), $this->file)) {
            return $this->renderContent($this->file, $variables);
        } elseif (Content::load($this->getTheme(), $this->defaultFile)) { // if no locale file exists -> render the default, without language suffix
            return $this->renderContent($this->defaultFile, $variables);
        } elseif ($this->file && $this->placeholder !== '' && $this->placeholder !== null) {
            return $this->createPlaceholderFile($variables);
        }

        return '';
    }

    protected function createPlaceholderFile($variables = [])
    {
        $markup = $this->formatPlaceholder($this->placeholder);

        $fileContent = Content::inTheme($this->getTheme());
        $fileContent->fill([
            'fileName' => $this->file,
            'markup' => $markup,
        ]);
        $fileContent->save();

        Cache::forget('contenteditor::content-' . $this->file);

        return $this->renderContent($this->file, $variables);
    }

    protected function formatPlaceholder($placeholder)
    {
        $placeholder = (string) $placeholder;

        if ($this->fixture) {
            return $placeholder;
        }

        $extension = strtolower(pathinfo($this->file, PATHINFO_EXTENSION));
        if (in_array($extension, ['', 'htm', 'html'], true) && strip_tags($placeholder) === $placeholder) {
            return '<p>' . $placeholder . '</p>';
        }

        return $placeholder;
    }

    protected function extractContentVariables()
    {
        $properties = $this->getProperties();
        $definedProperties = $this->defineProperties();

        $variables = array_diff_key($properties, $definedProperties);

        if (!empty($variables)) {
            parent::setProperties(array_intersect_key($properties, $definedProperties));
        }

        return $variables;
    }

    public function setFile($file)
    {
        // Compatability with RainLab.Translate
        if ($this->translateExists()) {
            return $this->setTranslateFile($file);
        }

        return $file;
    }

    public function setTranslateFile($file)
    {
        $translate = Translator::instance();
        $defaultLocale = $translate->getDefaultLocale();
        $locale = $translate->getLocale();

        // Compability with Rainlab.StaticPage
        // StaticPages content does not append default locale to file.
        if ($this->fileExists($file) && $locale === $defaultLocale) {
            return $file;
        }

        return substr_replace($file, '.' . $locale, strrpos($file, '.'), 0);
    }

    public function checkEditor()
    {
        $backendUser = BackendAuth::getUser();
        return $backendUser && $backendUser->hasAccess('samuell.contenteditor.editor');
    }

    public function fileExists($file)
    {
        return File::exists((new Content)->getFilePath($file));
    }

    public function translateExists()
    {
        return class_exists(Translator::class);
    }
}
