<?php

declare(strict_types=1);

namespace {
    error_reporting(E_ALL);
    set_error_handler(function (int $severity, string $message, string $file, int $line): bool {
        if (!(error_reporting() & $severity)) {
            return false;
        }
        throw new ErrorException($message, 0, $severity, $file, $line);
    });

    $assertions = 0;
    function assertTrue(bool $cond, string $msg): void {
        global $assertions;
        $assertions++;
        if (!$cond) {
            throw new RuntimeException("ASSERTION FAILED: {$msg}");
        }
    }
    function assertSame(mixed $expected, mixed $actual, string $msg): void {
        global $assertions;
        $assertions++;
        if ($expected !== $actual) {
            throw new RuntimeException(
                "ASSERTION FAILED: {$msg}\n  Expected: " . var_export($expected, true) . "\n  Actual:   " . var_export($actual, true)
            );
        }
    }

    $tmpDir = sys_get_temp_dir() . '/ce_test_' . uniqid();
    mkdir($tmpDir . '/temp', 0777, true);
    mkdir($tmpDir . '/theme/content', 0777, true);

    // Create a valid 100x80 PNG for upload/crop tests
    $srcPng = $tmpDir . '/sample.png';
    if (function_exists('imagecreatetruecolor')) {
        $im = imagecreatetruecolor(100, 80);
        imagefilledrectangle($im, 0, 0, 99, 79, imagecolorallocate($im, 20, 120, 200));
        imagepng($im, $srcPng);
        imagedestroy($im);
    } else {
        // Minimal 1x1 PNG fallback when GD is unavailable
        file_put_contents($srcPng, base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
        ));
    }

    class ApplicationException extends Exception {}
    class SystemException extends Exception {}
    class HttpAbortException extends Exception {
        public function __construct(public int $statusCode, string $message = '') {
            parent::__construct($message, $statusCode);
        }
    }

    class Less_Parser {
        private string $input = '';
        public function __construct(public array $options = []) {}
        public function parse(string $str): void {
            if (str_contains($str, '@undefinedVar')) {
                throw new Exception('variable @undefinedVar is undefined');
            }
            $this->input = $str;
        }
        public function getCss(): string {
            return preg_replace('/\s+/', '', $this->input);
        }
    }

    class TestState {
        public static array $cache = [];
        public static array $settings = [];
        public static array $post = [];
        public static array $input = [];
        public static array $files = [];
        public static array $config = [
            'filesystems.disks.media.url' => '/storage/app/media',
            'system.enable_csrf_protection' => true,
        ];
        public static array $contentFiles = [];
        public static array $mediaFiles = [];
        public static array $mediaFolders = ['/'];
        public static ?object $backendUser = null;
        public static string $locale = 'en';
        public static string $defaultLocale = 'en';
        public static string $sessionToken = 'secret-session-token';
        public static string $baseUrl = 'https://example.test/cms';
        public static string $tempDir = '';
        public static string $themePath = '';
        public static array $resizerCalls = [];
        public static array $rotateCalls = [];
        public static string $appLocale = 'en';
    }
    TestState::$tempDir = $tmpDir . '/temp';
    TestState::$themePath = $tmpDir . '/theme';

    function post(string $key, mixed $default = null): mixed {
        return TestState::$post[$key] ?? $default;
    }
    function config(string $key, mixed $default = null): mixed {
        return TestState::$config[$key] ?? $default;
    }
    function temp_path(string $path = ''): string {
        return TestState::$tempDir . ($path ? '/' . ltrim($path, '/') : '');
    }
    function plugins_path(string $path = ''): string {
        return dirname(__DIR__, 3) . ($path ? '/' . ltrim($path, '/') : '');
    }
    function abort(int $code, string $message = ''): never {
        throw new HttpAbortException($code, $message);
    }
    function now(): object {
        return new class {
            public function addHours(int $h): int { return time() + $h * 3600; }
        };
    }

    class Cache {
        public static function has(string $key): bool { return array_key_exists($key, TestState::$cache); }
        public static function get(string $key, mixed $default = null): mixed { return TestState::$cache[$key] ?? $default; }
        public static function forever(string $key, mixed $val): void { TestState::$cache[$key] = $val; }
        public static function forget(string $key): void { unset(TestState::$cache[$key]); }
        public static function remember(string $key, mixed $ttl, callable $cb): mixed {
            if (!array_key_exists($key, TestState::$cache)) {
                TestState::$cache[$key] = $cb();
            }
            return TestState::$cache[$key];
        }
    }

    class Config {
        public static function get(string $key, mixed $default = null): mixed {
            return TestState::$config[$key] ?? $default;
        }
    }

    class Session {
        public static function token(): string {
            return TestState::$sessionToken;
        }
    }

    class Url {
        public static function to(string $path): string {
            return rtrim(TestState::$baseUrl, '/') . '/' . ltrim($path, '/');
        }
    }

    class File {
        public static function exists(string $path): bool { return file_exists($path); }
        public static function get(string $path): string { return (string) file_get_contents($path); }
        public static function put(string $path, string $data): bool { return file_put_contents($path, $data) !== false; }
        public static function delete(string $path): bool { return file_exists($path) ? unlink($path) : false; }
        public static function makeDirectory(string $path, int $mode = 0777, bool $recursive = false, bool $force = false): bool {
            return is_dir($path) || mkdir($path, $mode, $recursive);
        }
        public static function name(string $path): string { return pathinfo($path, PATHINFO_FILENAME); }
        public static function extension(string $path): string { return pathinfo($path, PATHINFO_EXTENSION); }
    }

    class Lang {
        public static function getLocale(): string { return TestState::$appLocale; }
        public static function get(string $key): mixed {
            if ($key === 'samuell.contenteditor::lang.editor') {
                $path = dirname(__DIR__, 2) . '/lang/' . TestState::$appLocale . '/lang.php';
                if (file_exists($path)) {
                    $data = require $path;
                    return $data['editor'] ?? $key;
                }
            }
            return $key;
        }
    }

    class Input {
        public static function hasFile(string $key): bool { return isset(TestState::$files[$key]); }
        public static function file(string $key): mixed { return TestState::$files[$key] ?? null; }
        public static function get(string $key, mixed $default = null): mixed { return TestState::$input[$key] ?? $default; }
    }

    class Response {
        public static function json(array $data, int $status = 200): array {
            return ['status' => $status, 'data' => $data];
        }
        public static function make(string $body, int $status = 200): object {
            return new class($body, $status) {
                public array $headers = [];
                public function __construct(public string $body, public int $status) {}
                public function header(string $k, string $v): static { $this->headers[$k] = $v; return $this; }
            };
        }
    }

    class BackendAuth {
        public static function getUser(): ?object { return TestState::$backendUser; }
    }
}

namespace Illuminate\Routing {
    class Controller {}
}

namespace Backend\Facades {
    class BackendAuth {
        public static function getUser(): ?object { return \TestState::$backendUser; }
    }
}

namespace System\Classes {
    class PluginBase {}
}

namespace System\Models {
    class SettingModel {
        public static bool $parentCacheCleared = false;
        public static function get(string $key, mixed $default = null): mixed {
            return array_key_exists($key, \TestState::$settings) ? \TestState::$settings[$key] : $default;
        }
        public function clearCache(): void {
            self::$parentCacheCleared = true;
        }
    }
}

namespace October\Rain\Support {
    class Str {
        public static function slug(string $title, string $separator = '-'): string {
            $ascii = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $title);
            $str = strtolower($ascii !== false ? $ascii : $title);
            $str = preg_replace('/[^a-z0-9\s\-_]+/', '', $str) ?? '';
            $str = preg_replace('/[\s\-_]+/', $separator, trim($str)) ?? '';
            return trim($str, $separator);
        }
    }
}

namespace October\Rain\Filesystem {
    class Definitions {
        public static function get(string $type): array {
            return match ($type) {
                'imageExtensions', 'image_extensions' => ['jpg', 'jpeg', 'bmp', 'png', 'webp', 'avif', 'gif'],
                default => [],
            };
        }
    }
}

namespace October\Rain\Resize {
    class Resizer {
        public function __construct(private string $path) {}
        public static function open(string $path): self {
            return new self($path);
        }
        public function resize(int $width, int $height, array $options = []): self {
            \TestState::$resizerCalls[] = [
                'path' => $this->path,
                'width' => $width,
                'height' => $height,
                'options' => $options,
            ];
            return $this;
        }
        public function save(string $savePath): void {
            \TestState::$resizerCalls[array_key_last(\TestState::$resizerCalls)]['savedTo'] = $savePath;
        }
    }
}

namespace enshrined\svgSanitize {
    class Sanitizer {
        public function sanitize(string $dirty): string|false {
            if (!str_contains($dirty, '<svg')) {
                return false;
            }
            // Strip script tags for stub sanitization test
            return preg_replace('/<script\b[^>]*>[\s\S]*?<\/script>/i', '', $dirty) ?? $dirty;
        }
    }
}

namespace Intervention\Image\Drivers\Gd {
    class Driver {}
}

namespace Intervention\Image {
    class ImageManager {
        public function __construct(public mixed $driver) {}
        public function read(string $path): object {
            return new class($path) {
                private int $w = 100;
                private int $h = 80;
                public function __construct(private string $path) {}
                public function rotate(float $angle): static {
                    \TestState::$rotateCalls[] = ['path' => $this->path, 'angle' => $angle];
                    if (abs((int) $angle) === 90) {
                        [$this->w, $this->h] = [$this->h, $this->w];
                    }
                    return $this;
                }
                public function save(string $savePath): void {
                    file_put_contents($savePath, 'ROTATED-IMAGE');
                }
                public function width(): int { return $this->w; }
                public function height(): int { return $this->h; }
            };
        }
    }
}

namespace Media\Classes {
    class MediaLibraryItem {
        public function __construct(
            public string $path,
            public string $type,
            public string $publicUrl = ''
        ) {}
        public function getFileType(): ?string {
            if ($this->type !== 'file') return null;
            $ext = strtolower(pathinfo($this->path, PATHINFO_EXTENSION));
            return in_array($ext, ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif'], true) ? 'image' : 'document';
        }
    }

    class MediaLibrary {
        private static ?self $inst = null;
        public static function instance(): self {
            return self::$inst ??= new self();
        }
        public static function validatePath(string $path, bool $normalizeOnly = false): string {
            $path = str_replace('\\', '/', $path);
            $path = '/' . trim($path, '/');
            if ($normalizeOnly) return $path;
            if (str_contains($path, '..') || str_contains($path, '//')) {
                throw new \ApplicationException("Invalid file path specified: '{$path}'.");
            }
            return $path;
        }
        public function exists(string $path): bool {
            $path = self::validatePath($path);
            return array_key_exists($path, \TestState::$mediaFiles);
        }
        public function put(string $path, string $contents): void {
            $path = self::validatePath($path);
            \TestState::$mediaFiles[$path] = $contents;
        }
        public function get(string $path): string {
            $path = self::validatePath($path);
            if (!isset(\TestState::$mediaFiles[$path])) {
                throw new \ApplicationException("Media not found: {$path}");
            }
            return \TestState::$mediaFiles[$path];
        }
        public function getPathUrl(string $path): string {
            $path = self::validatePath($path);
            return rtrim(\TestState::$baseUrl, '/') . '/storage/app/media' . $path;
        }
        public function folderExists(string $path): bool {
            $path = self::validatePath($path);
            return in_array($path, \TestState::$mediaFolders, true);
        }
        public function listFolderContents(string $folder = '/', string $sortBy = 'title', mixed $filter = null, bool $ignoreFolders = false): array {
            $folder = self::validatePath($folder);
            $items = [];
            $prefix = $folder === '/' ? '/' : $folder . '/';
            foreach (\TestState::$mediaFolders as $f) {
                if ($f === $folder || !str_starts_with($f, $prefix)) continue;
                $rest = substr($f, strlen($prefix));
                if (!str_contains($rest, '/')) {
                    $items[] = new MediaLibraryItem($f, 'folder');
                }
            }
            foreach (array_keys(\TestState::$mediaFiles) as $p) {
                if (!str_starts_with($p, $prefix)) continue;
                $rest = substr($p, strlen($prefix));
                if (!str_contains($rest, '/')) {
                    $items[] = new MediaLibraryItem($p, 'file', $this->getPathUrl($p));
                }
            }
            return $items;
        }
    }
}

namespace RainLab\Translate\Classes {
    class Translator {
        public static function instance(): self { return new self(); }
        public function getLocale(): string { return \TestState::$locale; }
        public function getDefaultLocale(): string { return \TestState::$defaultLocale; }
    }
}

namespace Cms\Classes {
    class Content {
        public string $fileName = '';
        public string $markup = '';
        public ?string $themeName = null;

        public static function load(mixed $theme, ?string $fileName): ?self {
            if ($fileName === null || $fileName === '') return null;
            if (!array_key_exists($fileName, \TestState::$contentFiles)) return null;
            $c = new self();
            $c->fileName = $fileName;
            $c->markup = \TestState::$contentFiles[$fileName];
            return $c;
        }
        public static function inTheme(mixed $theme): self {
            $c = new self();
            $c->themeName = is_string($theme) ? $theme : 'demo';
            return $c;
        }
        public function fill(array $data): self {
            if (isset($data['fileName'])) $this->fileName = $data['fileName'];
            if (isset($data['markup'])) $this->markup = $data['markup'];
            return $this;
        }
        public function save(): bool {
            \TestState::$contentFiles[$this->fileName] = $this->markup;
            $full = $this->getFilePath($this->fileName);
            if (!is_dir(dirname($full))) {
                mkdir(dirname($full), 0777, true);
            }
            file_put_contents($full, $this->markup);
            return true;
        }
        public function getFilePath(?string $fileName = null): string {
            $fn = $fileName ?? $this->fileName;
            return \TestState::$themePath . '/content/' . ltrim($fn, '/');
        }
    }

    abstract class ComponentBase {
        public ?string $id = null;
        public array $page = [];
        protected array $properties = [];
        public array $addedCss = [];
        public array $addedJs = [];
        public array $renderedPartials = [];

        public function __construct(array $properties = []) {
            $this->properties = $properties;
        }
        public function setProperties($properties) {
            $this->properties = $properties;
        }
        public function setProperty($name, $value) {
            $this->properties[$name] = $value;
        }
        public function getProperties() {
            return $this->properties;
        }
        public function property($name, $default = null) {
            return $this->properties[$name] ?? $default;
        }
        public function getTheme() {
            return 'demo';
        }
        public function addCss($path, $attrs = []) { $this->addedCss[] = $path; }
        public function addJs($path, $attrs = []) { $this->addedJs[] = [$path, $attrs]; }
        public function renderPartial($partial, $params = []) {
            $this->renderedPartials[] = [$partial, $params];
            if ($partial === '@default.htm') {
                return sprintf(
                    '<editor file="%s" fixture="%s" class="%s" tools="%s">%s</editor>',
                    $this->file, $this->fixture, $this->class, $this->tools, $this->content
                );
            }
            if ($partial === '@render.htm') {
                $content = $params['content'] ?? '';
                $idAttr = $this->elementId ? ' id="' . $this->elementId . '"' : '';
                $clsAttr = $this->class ? ' class="' . $this->class . '"' : '';
                if ($this->fixture) {
                    return "<{$this->fixture}{$idAttr}{$clsAttr}>{$content}</{$this->fixture}>";
                }
                if ($this->class || $this->elementId) {
                    return "<div{$idAttr}{$clsAttr}>{$content}</div>";
                }
                return $content;
            }
            return '';
        }
        public function renderContent($file, $variables = []) {
            $markup = \TestState::$contentFiles[$file] ?? '';
            foreach ($variables as $k => $v) {
                $markup = str_replace('{' . $k . '}', (string) $v, $markup);
            }
            return $markup;
        }
    }
}

namespace {
    $root = dirname(__DIR__, 2);
    require $root . '/Plugin.php';
    require $root . '/models/Settings.php';
    require $root . '/components/ContentEditor.php';
    require $root . '/http/controllers/ImageController.php';
    require $root . '/http/controllers/MediaController.php';
    require $root . '/http/controllers/AdditionalStylesController.php';
    require $root . '/http/middleware/EditorPermissionsMiddleware.php';

    use Samuell\ContentEditor\Plugin;
    use Samuell\ContentEditor\Models\Settings;
    use Samuell\ContentEditor\Components\ContentEditor;
    use Samuell\ContentEditor\Http\Controllers\ImageController;
    use Samuell\ContentEditor\Http\Controllers\MediaController;
    use Samuell\ContentEditor\Http\Controllers\AdditionalStylesController;
    use Samuell\ContentEditor\Http\Middleware\EditorPermissionsMiddleware;

    // ---------------------------------------------------------------------
    // 1. Plugin metadata & lang keys
    // ---------------------------------------------------------------------
    $plugin = new Plugin();
    assertSame('samuell.contenteditor::lang.plugin.name', $plugin->pluginDetails()['name'], 'Plugin uses lang key for name');
    assertSame('contenteditor', $plugin->registerComponents()[ContentEditor::class], 'Plugin registers ContentEditor::class');
    assertSame(Settings::class, $plugin->registerSettings()['settings']['class'], 'Plugin registers Settings::class');
    assertTrue(isset($plugin->registerPermissions()['samuell.contenteditor.editor']), 'Plugin registers editor permission');

    // ---------------------------------------------------------------------
    // 2. Settings model
    // ---------------------------------------------------------------------
    $settingsModel = new Settings();
    assertTrue($settingsModel instanceof \System\Models\SettingModel, 'Settings extends SettingModel');
    assertTrue(array_key_exists('hr', $settingsModel->getEnabledButtonsOptions()), 'Settings buttons include hr');
    assertTrue(in_array('video', $settingsModel->getAllowedTagsOptions(), true), 'Settings allowed_tags includes video');
    assertTrue(in_array('a', $settingsModel->getAllowedTagsOptions(), true), 'Settings allowed_tags includes a (#36)');
    assertTrue(in_array('blockquote', $settingsModel->getAllowedTagsOptions(), true), 'Settings allowed_tags includes blockquote');
    assertSame(['suffix', 'folder'], array_keys($settingsModel->getLocaleStructureOptions()), 'Settings locale options');

    TestState::$settings['additional_styles'] = null;
    TestState::$cache = [];
    assertSame('', Settings::renderCss(), 'Empty additional_styles returns empty string');

    TestState::$cache = [];
    TestState::$settings['additional_styles'] = '.foo { color: red; }';
    assertSame('.foo{color:red;}', Settings::renderCss(), 'Compiles and caches CSS');
    assertTrue(Cache::has(Settings::CACHE_KEY), 'CSS cached');

    $settingsModel->clearCache();
    assertTrue(\System\Models\SettingModel::$parentCacheCleared, 'clearCache delegates to parent');
    assertTrue(!Cache::has(Settings::CACHE_KEY), 'clearCache forgets CSS cache');

    TestState::$settings['additional_styles'] = '.bad { color: @undefinedVar; }';
    assertTrue(str_starts_with(Settings::renderCss(), '/* '), 'Invalid LESS caught as CSS comment');

    $stylesResp = (new AdditionalStylesController())->render();
    assertSame(200, $stylesResp->status, 'AdditionalStylesController status 200');
    assertSame('text/css', $stylesResp->headers['Content-Type'], 'AdditionalStylesController Content-Type');

    // ---------------------------------------------------------------------
    // 3. ContentEditor combined behavior (#135, #130, #131, #132, #134, onSave guard, baseUrl/csrf)
    // ---------------------------------------------------------------------
    $editorUser = new class {
        public function hasAccess(string $perm): bool { return $perm === 'samuell.contenteditor.editor'; }
    };
    $renderTag = function (ContentEditor $comp, array $params): mixed {
        $comp->id = uniqid('contenteditor');
        $comp->setProperties(array_merge($comp->getProperties(), $params));
        return $comp->onRender();
    };

    TestState::$contentFiles = [];
    TestState::$cache = [];
    TestState::$locale = 'en';
    TestState::$defaultLocale = 'en';
    TestState::$settings = [
        'enabled_buttons' => ['bold', 'italic'],
        'style_palettes' => [],
        'allow_empty_paragraphs' => true,
        'locale_structure' => Settings::LOCALE_STRUCTURE_SUFFIX,
        'image_folder' => 'contenteditor',
    ];
    (new \Cms\Classes\Content())->fill(['fileName' => 'welcome.htm', 'markup' => '<p>Hello {name} from {city}!</p>'])->save();
    (new \Cms\Classes\Content())->fill(['fileName' => 'shared.htm', 'markup' => 'Shared Text'])->save();

    TestState::$backendUser = $editorUser;
    TestState::$appLocale = 'sk';
    $pageArr = [];
    $comp1 = new ContentEditor(['file' => '', 'fixture' => '', 'tools' => '', 'class' => '', 'id' => '', 'folder' => '', 'placeholder' => '']);
    $comp1->page = &$pageArr;
    $comp1->onRun();
    assertSame(true, $comp1->allowEmptyParagraphs, 'onRun sets allowEmptyParagraphs');
    assertSame('https://example.test/cms/contenteditor', $comp1->baseUrl, 'onRun sets subdirectory-aware baseUrl');
    assertSame('secret-session-token', $comp1->csrfToken, 'onRun sets csrfToken');
    assertSame('sk', $comp1->editorLocale, 'onRun resolves editorLocale (#86)');
    assertSame('Knižnica médií', $comp1->editorTranslations['Media Library'] ?? null, 'onRun merges plugin editor translations (#86)');
    assertSame('Tučné', $comp1->editorTranslations['Bold'] ?? null, 'onRun loads ContentTools JSON translations (#86)');
    assertSame(1, count($comp1->renderedPartials), 'First instance renders @scripts.htm once');
    TestState::$appLocale = 'en';

    $comp2 = new ContentEditor(['file' => '', 'fixture' => '', 'tools' => '', 'class' => '', 'placeholder' => '']);
    $comp2->page = &$pageArr;
    $comp2->onRun();
    assertSame(0, count($comp2->renderedPartials), 'Second instance skips duplicate @scripts.htm');

    // onSave refuses an empty file name and a non-editor, so the editor reports the failure
    $beforeCount = count(TestState::$contentFiles);
    $saveError = function (ContentEditor $comp): ?string {
        try {
            $comp->onSave();
        } catch (\ApplicationException $e) {
            return $e->getMessage();
        }
        return null;
    };
    TestState::$post = ['file' => '   ', 'content' => '<p>bad</p>'];
    assertSame('cms::lang.cms_object.file_name_required', $saveError($comp1), 'onSave rejects empty file name');
    TestState::$backendUser = null;
    TestState::$post = ['file' => 'shared.htm', 'content' => '<p>bad</p>'];
    assertSame('backend::lang.page.access_denied.label', $saveError($comp1), 'onSave rejects a non-editor');
    TestState::$backendUser = $editorUser;
    assertSame($beforeCount, count(TestState::$contentFiles), 'Refused saves write nothing');
    assertSame('Shared Text', TestState::$contentFiles['shared.htm'], 'Refused save leaves the file');

    // Valid save updates content
    TestState::$post = ['file' => 'shared.htm', 'content' => 'Updated Shared'];
    $comp1->onSave();
    assertSame('Updated Shared', TestState::$contentFiles['shared.htm'], 'onSave writes content');
    TestState::$contentFiles['shared.htm'] = 'Shared Text';

    // Multi-block isolation & raw cache + id/class wrapper consistency (#112, #83, #14)
    TestState::$backendUser = null;
    $comp = new ContentEditor(['file' => '', 'fixture' => '', 'tools' => '', 'class' => '', 'id' => '', 'folder' => '', 'placeholder' => '']);
    assertSame('<h1 id="main-hero" class="hero">Shared Text</h1>', $renderTag($comp, ['file' => 'shared.htm', 'fixture' => 'h1', 'id' => 'main-hero', 'class' => 'hero', 'tools' => 'bold', 'folder' => 'hero']), 'First block renders h1#main-hero.hero');
    assertSame('<div id="box-1" class="card">Shared Text</div>', $renderTag($comp, ['file' => 'shared.htm', 'id' => 'box-1', 'class' => 'card']), 'Non-fixture block with class/id renders div wrapper (#83, #112)');
    assertSame('Shared Text', $renderTag($comp, ['file' => 'shared.htm']), 'Plain block does not inherit previous fixture, id, class, or folder');
    assertSame('', $comp->folder, 'folder property resets cleanly between blocks (#14)');
    assertSame(3, $comp->renderCount, 'renderCount increments');

    // A content file changed outside the editor (backend, deploy) renders at once
    TestState::$contentFiles['shared.htm'] = 'Edited in backend';
    assertSame('Edited in backend', $renderTag($comp, ['file' => 'shared.htm']), 'Render reads the current file, not a 24h copy');
    TestState::$contentFiles['shared.htm'] = 'Shared Text';

    // Variables forwarding & non-leakage
    assertSame('<p>Hello John from Bratislava!</p>', $renderTag($comp, ['file' => 'welcome.htm', 'name' => 'John', 'city' => 'Bratislava']), 'Variables substituted');
    assertSame('<p>Hello Jane from Vienna!</p>', $renderTag($comp, ['file' => 'welcome.htm', 'name' => 'Jane', 'city' => 'Vienna']), 'Variables not cross-cached');
    assertSame('<p>Hello {name} from {city}!</p>', $renderTag($comp, ['file' => 'welcome.htm']), 'Variables do not leak to static block');

    TestState::$backendUser = $editorUser;
    $editorOut = $renderTag($comp, ['file' => 'welcome.htm', 'name' => 'John']);
    assertTrue(str_contains($editorOut, '{name}'), 'Editor mode preserves {name}');

    // Placeholder + variables + non-leakage
    TestState::$backendUser = null;
    assertSame('<p>Welcome, Alice!</p>', $renderTag($comp, ['file' => 'greeting.htm', 'placeholder' => 'Welcome, {user}!', 'user' => 'Alice']), 'Placeholder + variables work together');
    assertSame('<p>Welcome, {user}!</p>', TestState::$contentFiles['greeting.en.htm'], 'Placeholder file stores raw {user}');
    assertSame('', $renderTag($comp, ['file' => 'missing.htm']), 'Missing file without placeholder returns empty');
    assertTrue(!isset(TestState::$contentFiles['missing.en.htm']), 'Placeholder does not leak');
    assertSame('<h2>0</h2>', $renderTag($comp, ['file' => 'title.htm', 'fixture' => 'h2', 'placeholder' => '0']), 'Falsy "0" placeholder works');
    assertSame('0', TestState::$contentFiles['title.en.htm'], 'Fixture placeholder not wrapped in <p>');

    // Multilingual folder mode + fallbacks + placeholder
    TestState::$settings['locale_structure'] = Settings::LOCALE_STRUCTURE_FOLDER;
    TestState::$locale = 'sk';
    TestState::$cache = [];
    (new \Cms\Classes\Content())->fill(['fileName' => 'about.sk.htm', 'markup' => '<p>O nas</p>'])->save();
    assertSame('<p>O nas</p>', $renderTag($comp, ['file' => 'about.htm']), 'Folder mode falls back to legacy suffix');
    (new \Cms\Classes\Content())->fill(['fileName' => 'en/sub/page.htm', 'markup' => '<p>EN {x}</p>'])->save();
    assertSame('<p>EN 42</p>', $renderTag($comp, ['file' => 'sub/page.htm', 'x' => '42']), 'Folder mode falls back to default locale folder with vars');
    assertSame('<p>Ahoj</p>', $renderTag($comp, ['file' => 'new/block.htm', 'placeholder' => 'Ahoj']), 'Folder mode creates missing placeholder in sk/new/block.htm');
    assertSame('<p>Ahoj</p>', TestState::$contentFiles['sk/new/block.htm'], 'Created at sk/new/block.htm');

    TestState::$locale = 'en';
    (new \Cms\Classes\Content())->fill(['fileName' => 'static-root.htm', 'markup' => '<p>Root</p>'])->save();
    assertSame('static-root.htm', $comp->setFile('static-root.htm'), 'Default locale preserves existing root file');
    assertSame('en/brand-new.htm', $comp->setFile('brand-new.htm'), 'Default locale uses folder for new file');
    assertSame('', $comp->setFile(null), 'setFile(null) safe');
    assertSame(false, $comp->fileExists(null), 'fileExists(null) false');

    // ---------------------------------------------------------------------
    // 4. ImageController (upload, cleanFileName, collision deduplication, crop)
    // ---------------------------------------------------------------------
    $imgCtrl = new ImageController();
    $makeUpload = fn(string $name, string $ext, string $path) => new class($name, $ext, $path) {
        public function __construct(private string $name, private string $ext, private string $path) {}
        public function getClientOriginalName(): string { return $this->name; }
        public function getClientOriginalExtension(): string { return $this->ext; }
        public function isValid(): bool { return true; }
        public function getRealPath(): string { return $this->path; }
        public function getPath(): string { return dirname($this->path); }
        public function getFileName(): string { return basename($this->path); }
        public function getErrorMessage(): string { return ''; }
    };

    TestState::$files = ['image' => $makeUpload('Obrázok č.1!.PNG', 'PNG', $srcPng)];
    TestState::$input = ['folder' => '/blog/sub'];
    $up1 = $imgCtrl->upload();
    assertSame(200, $up1['status'], 'First upload 200');
    assertSame('/blog/sub/obrazok-c1.png', $up1['data']['filePath'], 'Non-latin name slugged');
    assertSame('obrazok-c1.png', $up1['data']['filename'], 'Filename returned');

    // Duplicate upload does NOT overwrite; appends -1, -2
    $up2 = $imgCtrl->upload();
    assertSame('/blog/sub/obrazok-c1-1.png', $up2['data']['filePath'], 'Duplicate upload gets -1 suffix');
    assertSame('obrazok-c1-1.png', $up2['data']['filename'], 'Duplicate filename reflects -1 suffix');
    $up3 = $imgCtrl->upload();
    assertSame('/blog/sub/obrazok-c1-2.png', $up3['data']['filePath'], 'Third upload gets -2 suffix');

    // Root folder upload
    TestState::$input = ['folder' => '/'];
    $upRoot = $imgCtrl->upload();
    assertSame('/obrazok-c1.png', $upRoot['data']['filePath'], 'Root folder single leading slash');

    // Blocked extension rejected
    TestState::$files = ['image' => $makeUpload('evil.php', 'php', $srcPng)];
    $rejected = false;
    try { $imgCtrl->upload(); } catch (ApplicationException) { $rejected = true; }
    assertTrue($rejected, 'Blocked file extension throws ApplicationException');

    // Save with crop uses Resizer::resize(..., ['mode' => 'crop', 'offset' => [x, y], 'quality' => 100])
    TestState::$resizerCalls = [];
    TestState::$post = [
        'url' => 'https://example.test/cms/storage/app/media/blog/sub/obrazok-c1.png',
        'filePath' => '/blog/sub/obrazok-c1.png',
        'width' => '100',
        'height' => '80',
        'crop' => '0.5,0.5,1,1',
        'alt' => 'Cropped',
    ];
    $saveRes = $imgCtrl->save();
    assertSame(200, $saveRes['status'], 'Save cropped 200');
    assertSame('/storage/app/media/blog/sub/obrazok-c1-c.png', $saveRes['data']['filePath'], 'Cropped filePath returned');
    assertSame([50, 40], $saveRes['data']['size'], 'Cropped dimensions [50, 40]');
    assertSame(1, count(TestState::$resizerCalls), 'Resizer::resize called once');
    assertSame('crop', TestState::$resizerCalls[0]['options']['mode'], 'Resizer uses crop mode');
    assertSame([50, 40], TestState::$resizerCalls[0]['options']['offset'], 'Resizer offset [50, 40]');
    assertSame(100, TestState::$resizerCalls[0]['options']['quality'], 'Resizer quality 100');
    assertTrue(!file_exists(temp_path() . '/blog/sub/obrazok-c1.png'), 'Temp file cleaned up');

    // SVG upload sanitization & viewBox dimension parsing (#87)
    $srcSvg = $tmpDir . '/logo.svg';
    file_put_contents($srcSvg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><script>alert(1)</script><rect width="240" height="120"/></svg>');
    TestState::$files = ['image' => $makeUpload('logo.svg', 'svg', $srcSvg)];
    TestState::$input = ['folder' => '/blog'];
    $upSvg = $imgCtrl->upload();
    assertSame(200, $upSvg['status'], 'SVG upload returns 200 (#87)');
    assertSame('/blog/logo.svg', $upSvg['data']['filePath'], 'SVG uploaded to /blog/logo.svg');
    assertSame([240, 120], $upSvg['data']['size'], 'SVG dimensions parsed from viewBox');
    assertTrue(!str_contains(TestState::$mediaFiles['/blog/logo.svg'], '<script>'), 'SVG script tag stripped by sanitizer');

    // Save on SVG skips raster Resizer crop
    TestState::$resizerCalls = [];
    TestState::$post = ['url' => 'https://example.test/cms/storage/app/media/blog/logo.svg', 'filePath' => '/blog/logo.svg', 'width' => '240', 'height' => '120', 'crop' => '0,0,0.5,0.5', 'alt' => 'Logo'];
    $saveSvg = $imgCtrl->save();
    assertSame(0, count(TestState::$resizerCalls), 'SVG save skips Resizer crop');
    assertSame('/storage/app/media/blog/logo.svg', $saveSvg['data']['filePath'], 'SVG save returns original path');

    // ImageController::rotate() rotates raster image and creates -r file without overwriting original
    TestState::$rotateCalls = [];
    TestState::$post = ['filePath' => '/blog/sub/obrazok-c1.png', 'direction' => 'CW'];
    $rotRes = $imgCtrl->rotate();
    assertSame(200, $rotRes['status'], 'Rotate CW returns 200');
    assertSame('/blog/sub/obrazok-c1-r.png', $rotRes['data']['filePath'], 'Rotated file saved as -r.png');
    assertSame([80, 100], $rotRes['data']['size'], 'Rotated dimensions swapped [80, 100]');
    assertSame(-90.0, TestState::$rotateCalls[0]['angle'], 'CW rotates by -90 degrees');
    assertTrue(!file_exists(temp_path() . '/blog/sub/obrazok-c1.png'), 'Rotate temp file cleaned up');

    // Rotate rejects SVG and invalid direction
    $svgRotThrew = false;
    TestState::$post = ['filePath' => '/blog/logo.svg', 'direction' => 'CCW'];
    try { $imgCtrl->rotate(); } catch (ApplicationException) { $svgRotThrew = true; }
    assertTrue($svgRotThrew, 'Rotate rejects SVG files');

    $badDirThrew = false;
    TestState::$post = ['filePath' => '/blog/sub/obrazok-c1.png', 'direction' => 'FLIP'];
    try { $imgCtrl->rotate(); } catch (ApplicationException) { $badDirThrew = true; }
    assertTrue($badDirThrew, 'Rotate rejects invalid direction');

    // ---------------------------------------------------------------------
    // 5. MediaController::list()
    // ---------------------------------------------------------------------
    TestState::$mediaFolders = ['/', '/blog', '/blog/sub'];
    TestState::$mediaFiles['/blog/doc.pdf'] = '%PDF';
    TestState::$mediaFiles['/blog/hero.jpg'] = 'JPEG';
    $mediaCtrl = new MediaController();

    TestState::$input = [];
    $listRoot = $mediaCtrl->list();
    assertSame('/', $listRoot['data']['folder'], 'Missing default folder falls back to /');
    assertSame(null, $listRoot['data']['parent'], 'Root parent is null');

    TestState::$input = ['folder' => '/blog'];
    $listBlog = $mediaCtrl->list();
    assertSame(['sub'], array_column($listBlog['data']['folders'], 'name'), '/blog lists sub');
    $blogFileNames = array_column($listBlog['data']['files'], 'name');
    sort($blogFileNames);
    assertSame(['hero.jpg', 'logo.svg'], $blogFileNames, '/blog lists raster images and SVGs while excluding PDF');

    TestState::$input = ['folder' => '/../etc'];
    assertSame(400, $mediaCtrl->list()['status'], 'Path traversal returns 400');

    // ---------------------------------------------------------------------
    // 6. EditorPermissionsMiddleware (auth + CSRF)
    // ---------------------------------------------------------------------
    $mw = new EditorPermissionsMiddleware();
    $makeReq = fn(string $method, ?string $headerToken = null, ?string $inputToken = null) => new class($method, $headerToken, $inputToken) {
        public function __construct(private string $method, private ?string $h, private ?string $i) {}
        public function method(): string { return $this->method; }
        public function header(string $k): ?string { return $k === 'X-CSRF-TOKEN' ? $this->h : null; }
        public function input(string $k, mixed $default = null): mixed { return $k === '_token' && $this->i !== null ? $this->i : $default; }
    };

    // Unauthenticated -> 404
    TestState::$backendUser = null;
    $code = 0;
    try { $mw->handle($makeReq('GET'), fn($r) => 'ok'); } catch (HttpAbortException $e) { $code = $e->statusCode; }
    assertSame(404, $code, 'Unauthenticated user receives 404');

    // Authorized GET -> allowed without CSRF
    TestState::$backendUser = $editorUser;
    assertSame('ok', $mw->handle($makeReq('GET'), fn($r) => 'ok'), 'Authorized GET passes without CSRF');

    // Authorized POST with missing/wrong CSRF -> 403
    $code = 0;
    try { $mw->handle($makeReq('POST'), fn($r) => 'ok'); } catch (HttpAbortException $e) { $code = $e->statusCode; }
    assertSame(403, $code, 'POST without CSRF token receives 403');

    $code = 0;
    try { $mw->handle($makeReq('POST', 'wrong-token'), fn($r) => 'ok'); } catch (HttpAbortException $e) { $code = $e->statusCode; }
    assertSame(403, $code, 'POST with wrong CSRF token receives 403');

    // Authorized POST with valid X-CSRF-TOKEN or _token -> allowed
    assertSame('ok', $mw->handle($makeReq('POST', 'secret-session-token'), fn($r) => 'ok'), 'POST with valid X-CSRF-TOKEN passes');
    assertSame('ok', $mw->handle($makeReq('POST', null, 'secret-session-token'), fn($r) => 'ok'), 'POST with valid _token passes');

    // CSRF disabled via config -> POST allowed without token
    TestState::$config['system.enable_csrf_protection'] = false;
    assertSame('ok', $mw->handle($makeReq('POST'), fn($r) => 'ok'), 'POST passes when CSRF protection disabled in config');
    TestState::$config['system.enable_csrf_protection'] = true;

    // ---------------------------------------------------------------------
    // 7. Translation files & key parity
    // ---------------------------------------------------------------------
    $flatten = function (array $arr, string $prefix = '') use (&$flatten): array {
        $out = [];
        foreach ($arr as $k => $v) {
            $key = $prefix === '' ? (string) $k : $prefix . '.' . $k;
            if (is_array($v)) $out += $flatten($v, $key);
            else $out[$key] = $v;
        }
        return $out;
    };
    $enData = require $root . '/lang/en/lang.php';
    $enKeys = $flatten($enData);
    $localeFiles = glob($root . '/lang/*/lang.php');
    assertTrue(count($localeFiles) >= 16, 'At least 16 translation files present');
    foreach ($localeFiles as $lf) {
        $flat = $flatten(require $lf);
        assertSame(array_keys($enKeys), array_keys($flat), "Key parity for {$lf}");
        foreach ($flat as $k => $val) {
            assertTrue(is_string($val) && trim($val) !== '', "Non-empty {$k} in {$lf}");
        }
        assertTrue(str_contains($flat['settings.locale_structure_suffix'], '{locale}'), "suffix placeholder in {$lf}");
        assertTrue(str_contains($flat['settings.locale_structure_folder'], '{locale}'), "folder placeholder in {$lf}");
    }
    foreach (['Plugin.php', 'components/ContentEditor.php', 'models/Settings.php', 'models/settings/fields.yaml'] as $src) {
        if (preg_match_all('/samuell\.contenteditor::lang\.([a-z0-9_.]+)/i', file_get_contents($root . '/' . $src), $m)) {
            foreach ($m[1] as $ref) {
                $exists = array_key_exists($ref, $enKeys) || array_key_exists($ref, $enData);
                assertTrue($exists, "Referenced lang key {$ref} exists in lang/en/lang.php");
            }
        }
    }

    // Verify ContentTools frontend translation JSON files are valid
    $ctJsonFiles = glob($root . '/assets/translations/*.json');
    assertTrue(count($ctJsonFiles) === 15, 'All 15 non-English ContentTools translation JSON files present');
    foreach ($ctJsonFiles as $jf) {
        $decoded = json_decode((string) file_get_contents($jf), true, 512, JSON_THROW_ON_ERROR);
        assertTrue(is_array($decoded) && count($decoded) >= 40, "Valid ContentTools JSON {$jf}");
    }

    // ---------------------------------------------------------------------
    // 8. composer.json validation
    // ---------------------------------------------------------------------
    $composer = json_decode((string) file_get_contents($root . '/composer.json'), true, 512, JSON_THROW_ON_ERROR);
    assertSame('^8.2', $composer['require']['php'], 'composer.json requires PHP ^8.2');

    // Cleanup temp directory
    $it = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($tmpDir, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::CHILD_FIRST
    );
    foreach ($it as $f) {
        $f->isDir() ? rmdir($f->getPathname()) : unlink($f->getPathname());
    }
    rmdir($tmpDir);

    echo "PHP TEST SUITE PASSED ({$assertions} assertions, PHP " . PHP_VERSION . ")\n";
}
