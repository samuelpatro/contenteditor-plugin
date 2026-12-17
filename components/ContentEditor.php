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
    public $buttons;
    public $palettes;

    public $renderCount;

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

            // put content tools js + css
            $this->addCss('assets/content-tools.min.css');
            $this->addCss('assets/contenteditor.css');
            $this->addJs('assets/content-tools.min.js', ['defer' => true]);
            $this->addJs('assets/contenteditor.js', ['defer' => true]);

            // Add scripts only once
            $this->renderPartial('@scripts.htm');
        }
    }

    public function onRender()
    {
        $this->renderCount = $this->page['renderCount'] += 1;

        $this->defaultFile = $this->property('file');
        $this->file = $this->setFile($this->property('file'));
        $this->fixture = $this->property('fixture');
        $this->tools = $this->property('tools');
        $this->class = $this->property('class');

        $variables = $this->extractContentVariables();

        if ($this->checkEditor()) {
            // Keep raw {variable} placeholders unrendered in editor mode so saving does not overwrite them
            $this->content = $this->getFile();
        } elseif (!empty($variables)) {
            $content = $this->getFile($variables);
            return $this->renderPartial('@render.htm', ['content' => $content]);
        } else {
            return Cache::remember('contenteditor::content-' . $this->file, now()->addHours(24), function () {
                $content = $this->getFile();
                return $this->renderPartial('@render.htm', ['content' => $content]);
            });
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
        }

        return '';
    }

    protected function extractContentVariables()
    {
        $properties = $this->getProperties();
        $definedProperties = $this->defineProperties();

        $variables = array_diff_key($properties, $definedProperties);

        if (!empty($variables)) {
            $this->setProperties(array_intersect_key($properties, $definedProperties));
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
