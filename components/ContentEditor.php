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

        $content = $this->getFile();

        if ($this->checkEditor()) {
            $this->content = $content;
        } else {
            return Cache::remember('contenteditor::content-' . $this->file, now()->addHours(24), function () use ($content) {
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

    public function getFile()
    {
        foreach ($this->getFileCandidates() as $candidate) {
            if (Content::load($this->getTheme(), $candidate)) {
                return $this->renderContent($candidate);
            }
        }

        return '';
    }

    protected function getFileCandidates()
    {
        $candidates = [$this->file];

        if ($this->translateExists() && $this->useLocaleFolders() && !empty($this->defaultFile)) {
            $translate = Translator::instance();
            $locale = $translate->getLocale();
            $defaultLocale = $translate->getDefaultLocale();

            // Fall back to legacy suffix file for the active locale before falling back to default locale
            $candidates[] = $this->addLocaleSuffix($this->defaultFile, $locale);

            if ($locale !== $defaultLocale) {
                $candidates[] = $this->addLocaleFolder($this->defaultFile, $defaultLocale);
            }
        }

        $candidates[] = $this->defaultFile;

        return array_values(array_unique(array_filter($candidates)));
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
        if (empty($file)) {
            return $file;
        }

        $translate = Translator::instance();
        $defaultLocale = $translate->getDefaultLocale();
        $locale = $translate->getLocale();

        if ($this->useLocaleFolders()) {
            $localizedFile = $this->addLocaleFolder($file, $locale);

            // Preserve compatibility with RainLab.StaticPage and existing root default-locale files
            if ($locale === $defaultLocale && !$this->fileExists($localizedFile) && $this->fileExists($file)) {
                return $file;
            }

            return $localizedFile;
        }

        // Compability with Rainlab.StaticPage
        // StaticPages content does not append default locale to file.
        if ($this->fileExists($file) && $locale === $defaultLocale) {
            return $file;
        }

        return $this->addLocaleSuffix($file, $locale);
    }

    protected function useLocaleFolders()
    {
        return Settings::get('locale_structure', Settings::LOCALE_STRUCTURE_SUFFIX) === Settings::LOCALE_STRUCTURE_FOLDER;
    }

    protected function addLocaleFolder($file, $locale)
    {
        $normalizedFile = ltrim($file, '/');

        if ($normalizedFile === '') {
            return $file;
        }

        if (strpos($normalizedFile, $locale . '/') === 0) {
            return $normalizedFile;
        }

        return $locale . '/' . $normalizedFile;
    }

    protected function addLocaleSuffix($file, $locale)
    {
        $lastSlash = strrpos($file, '/');
        $lastDot = strrpos($file, '.');

        if ($lastDot !== false && ($lastSlash === false ? $lastDot > 0 : $lastDot > $lastSlash + 1)) {
            return substr_replace($file, '.' . $locale, $lastDot, 0);
        }

        return $file . '.' . $locale;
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
