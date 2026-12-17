<?php

namespace Samuell\ContentEditor\Components;

use BackendAuth;
use Cache;
use Cms\Classes\ComponentBase;
use Cms\Classes\Content;
use File;
use RainLab\Translate\Classes\Translator;
use Samuell\ContentEditor\Models\Settings;
use Session;
use Url;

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
    public $baseUrl;
    public $csrfToken;

    public $renderCount = 0;

    protected ?array $defaultProperties = null;

    public function setProperties($properties)
    {
        if ($this->id !== null && $this->defaultProperties === null) {
            $this->defaultProperties = $this->getProperties();
        }

        parent::setProperties($properties);
    }

    public function componentDetails(): array
    {
        return [
            'name' => 'samuell.contenteditor::lang.component.name',
            'description' => 'samuell.contenteditor::lang.component.description'
        ];
    }

    public function defineProperties(): array
    {
        return [
            'file' => [
                'title' => 'samuell.contenteditor::lang.component.file_title',
                'description' => 'samuell.contenteditor::lang.component.file_description',
                'default' => '',
                'type' => 'dropdown'
            ],
            'fixture' => [
                'title' => 'samuell.contenteditor::lang.component.fixture_title',
                'description' => 'samuell.contenteditor::lang.component.fixture_description',
                'default' => ''
            ],
            'tools' => [
                'title' => 'samuell.contenteditor::lang.component.tools_title',
                'description' => 'samuell.contenteditor::lang.component.tools_description',
                'default' => ''
            ],
            'class' => [
                'title' => 'samuell.contenteditor::lang.component.class_title',
                'description' => 'samuell.contenteditor::lang.component.class_description',
                'default' => ''
            ],
            'placeholder' => [
                'title' => 'samuell.contenteditor::lang.component.placeholder_title',
                'description' => 'samuell.contenteditor::lang.component.placeholder_description',
                'default' => ''
            ],
        ];
    }

    public function getFileOptions(): array
    {
        return Content::sortBy('baseFileName')->lists('baseFileName', 'fileName');
    }

    public function onRun(): void
    {
        if ($this->checkEditor()) {

            $this->buttons = Settings::get('enabled_buttons');
            $this->palettes = Settings::get('style_palettes');
            $this->allowEmptyParagraphs = (bool) Settings::get('allow_empty_paragraphs', false);
            $this->baseUrl = Url::to('/contenteditor');
            $this->csrfToken = Session::token();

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

    public function onSave(): void
    {
        if ($this->checkEditor()) {
            $fileName = post('file');
            if (!is_string($fileName) || trim($fileName) === '') {
                return;
            }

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

    public function getFile(array $variables = []): mixed
    {
        foreach ($this->getFileCandidates() as $candidate) {
            if (Content::load($this->getTheme(), $candidate)) {
                return $this->renderContent($candidate, $variables);
            }
        }

        if ($this->file && $this->placeholder !== '' && $this->placeholder !== null) {
            return $this->createPlaceholderFile($variables);
        }

        return '';
    }

    protected function createPlaceholderFile(array $variables = []): mixed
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

    protected function formatPlaceholder(mixed $placeholder): string
    {
        $placeholder = (string) $placeholder;

        if ($this->fixture) {
            return $placeholder;
        }

        $extension = strtolower(pathinfo((string) $this->file, PATHINFO_EXTENSION));
        if (in_array($extension, ['', 'htm', 'html'], true) && strip_tags($placeholder) === $placeholder) {
            return '<p>' . $placeholder . '</p>';
        }

        return $placeholder;
    }

    protected function extractContentVariables(): array
    {
        $properties = $this->getProperties();
        $definedProperties = $this->defineProperties();

        $variables = array_diff_key($properties, $definedProperties);

        if (!empty($variables)) {
            parent::setProperties(array_intersect_key($properties, $definedProperties));
        }

        return $variables;
    }

    protected function getFileCandidates(): array
    {
        $candidates = [$this->file];

        if ($this->translateExists() && $this->useLocaleFolders() && !empty($this->defaultFile)) {
            $translate = Translator::instance();
            $locale = $translate->getLocale();
            $defaultLocale = $translate->getDefaultLocale();

            // Fall back to legacy suffix file for the active locale before falling back to default locale
            $candidates[] = $this->addLocaleSuffix((string) $this->defaultFile, (string) $locale);

            if ($locale !== $defaultLocale) {
                $candidates[] = $this->addLocaleFolder((string) $this->defaultFile, (string) $defaultLocale);
            }
        }

        $candidates[] = $this->defaultFile;

        return array_values(array_unique(array_filter($candidates)));
    }

    public function setFile(?string $file): string
    {
        $file = (string) $file;

        // Compatibility with RainLab.Translate
        if ($this->translateExists()) {
            return $this->setTranslateFile($file);
        }

        return $file;
    }

    public function setTranslateFile(?string $file): string
    {
        $file = (string) $file;

        if ($file === '') {
            return $file;
        }

        $translate = Translator::instance();
        $defaultLocale = (string) $translate->getDefaultLocale();
        $locale = (string) $translate->getLocale();

        if ($this->useLocaleFolders()) {
            $localizedFile = $this->addLocaleFolder($file, $locale);

            // Preserve compatibility with RainLab.StaticPage and existing root default-locale files
            if ($locale === $defaultLocale && !$this->fileExists($localizedFile) && $this->fileExists($file)) {
                return $file;
            }

            return $localizedFile;
        }

        // Compatibility with RainLab.StaticPage
        // StaticPages content does not append default locale to file.
        if ($this->fileExists($file) && $locale === $defaultLocale) {
            return $file;
        }

        return $this->addLocaleSuffix($file, $locale);
    }

    protected function useLocaleFolders(): bool
    {
        return Settings::get('locale_structure', Settings::LOCALE_STRUCTURE_SUFFIX) === Settings::LOCALE_STRUCTURE_FOLDER;
    }

    protected function addLocaleFolder(string $file, string $locale): string
    {
        $normalizedFile = ltrim($file, '/');

        if ($normalizedFile === '') {
            return $file;
        }

        if (str_starts_with($normalizedFile, $locale . '/')) {
            return $normalizedFile;
        }

        return $locale . '/' . $normalizedFile;
    }

    protected function addLocaleSuffix(string $file, string $locale): string
    {
        $lastSlash = strrpos($file, '/');
        $lastDot = strrpos($file, '.');

        if ($lastDot !== false && ($lastSlash === false ? $lastDot > 0 : $lastDot > $lastSlash + 1)) {
            return substr_replace($file, '.' . $locale, $lastDot, 0);
        }

        return $file . '.' . $locale;
    }

    public function checkEditor(): bool
    {
        $backendUser = BackendAuth::getUser();

        return (bool) ($backendUser && $backendUser->hasAccess('samuell.contenteditor.editor'));
    }

    public function fileExists(?string $file): bool
    {
        if ($file === null || $file === '') {
            return false;
        }

        $theme = $this->getTheme();
        $content = $theme ? Content::inTheme($theme) : new Content;

        return File::exists($content->getFilePath($file));
    }

    public function translateExists(): bool
    {
        return class_exists(Translator::class);
    }
}
