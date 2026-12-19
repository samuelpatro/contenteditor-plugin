# <img src="docs/images/logo.png" width="60px" valign="center" alt="Content Editor for OctoberCMS"> Content Editor for OctoberCMS

Edit content files directly on front-end pages using ContentTools.

https://octobercms.com/plugin/samuell-contenteditor

<img src="docs/images/preview.png" alt="Content Editor preview">

### Requirements

* OctoberCMS v4 or v5 (use v1.3.6 for OctoberCMS v3 and older PHP versions)
* PHP 8.2 or higher

### Installation

Install via Composer:

```bash
composer require samuell/contenteditor-plugin
```

Or install `Samuell.ContentEditor` from the OctoberCMS Marketplace in **Settings -> System Updates**.

### Permissions

Grant backend users the following permissions under **Settings -> Administrators** (tab **Content Editor**):

* `samuell.contenteditor.editor` (Allow to use content editor on frontend)
* `samuell.contenteditor.access_settings` (Access content editor settings)

### Usage

1. Attach the **Content Editor** (`contenteditor`) component to a CMS page or layout.
2. Ensure your layout includes `{% framework %}` and `{% scripts %}` for AJAX requests and `{% styles %}` for custom CSS.
3. Render editable content blocks in your template (missing files are created automatically on save, or on first render when `placeholder` is set):

```twig
{% component 'contenteditor' file="filename_in_content.htm" %}
```

##### Properties

* `file`: Content block filename to edit, optional. Creates the file automatically if it does not exist.
* `fixture`: Fixed HTML tag name for inline text blocks with a simplified toolbar (headers, spans, etc.).
* `tools`: Comma-separated list of enabled tools (`*` enables all default tools; leave empty to use the buttons configured in Content Editor Settings).
* `class`: CSS class or classes applied to the block element (renders a wrapping `<div>` for non-fixture blocks when set, keeping editor and visitor layouts consistent).
* `id`: HTML `id` attribute applied to the block element.
* `folder`: Per-block Media Library folder for image uploads and browsing (defaults to the global Images folder setting).
* `placeholder`: Initial text or HTML used to create the content file on first render when it does not exist yet.

Example:

```twig
{% component 'contenteditor' file="filename_in_content.htm" fixture="h3" id="hero-title" class="my-class" folder="hero" tools="bold,italic" placeholder="Initial heading" %}
```

##### Passing variables

Any extra parameters passed to the component tag are forwarded to the content block, matching OctoberCMS content block variable syntax:

```twig
{% component 'contenteditor' file="welcome.htm" name="John" city="New York" %}
```

Inside `welcome.htm`:

```html
<p>Hello {name}, welcome to {city}.</p>
```

Variables are substituted for visitors while raw `{variable}` placeholders stay intact in editor mode so saving does not overwrite them.

##### Multilingual file structure

When RainLab.Translate is installed, you can choose how translated content files are organized in Content Editor Settings:

* Filename suffix (default): `myfile.{locale}.htm` and `myfolder/myfile.{locale}.htm`
* Locale folder: `{locale}/myfile.htm` and `{locale}/myfolder/myfile.htm`

In locale folder mode, missing translations automatically fall back to any existing legacy suffix file, the default locale folder file, and then the base file path.

##### Images and video

* **Image dialog**: Upload raster images or sanitized `.svg` files to the configured Media Library folder (or to a per-block `folder` or currently open folder), browse existing server images via the built-in **Media Library** picker, rotate and crop images on the server, or insert images directly by URL. Duplicate upload filenames are automatically deduplicated (`-1`, `-2`, etc.) to avoid overwriting existing files.
* **Video dialog**: Paste a YouTube or Vimeo link for iframe embeds, or paste a direct HTML5 video URL (`.mp4`, `.m4v`, `.webm`, `.ogv`, `.ogg`) or toggle **HTML5** to insert a native `<video controls>` element.

##### Translations

Both backend settings and the front-end ContentTools editor UI automatically localize to the active locale across 16 languages (`en`, `sk`, `cs`, `de`, `es`, `fr`, `hu`, `it`, `ja`, `nl`, `pl`, `pt-br`, `sv`, `tr`, `uk`, `zh-cn`).

##### Editor settings

In **Settings -> Content Editor Settings**, you can configure:

* **Buttons**: Choose which ContentTools toolbar buttons are enabled by default.
* **Images folder name**: Default Media Library folder for uploaded images.
* **Allow empty paragraphs**: Opt-in setting to preserve empty `<p>` blocks for vertical spacing instead of detaching them on blur.
* **Multilingual file structure**: Choose between filename suffix and locale folder layout when using RainLab.Translate.
* **Style palettes** and **Additional CSS**: Define reusable CSS/LESS classes (including multiple space-separated classes such as `btn btn-primary`) and allowed tags (`a`, `p`, `img`, `video`, `ul`, `ol`, `blockquote`, headings, etc.) for editors.

##### Tools list

* `bold`: Bold (`<strong>`)
* `italic`: Italic (`<em>`)
* `link`: Link (`<a>`)
* `small`: Small (`<small>`)
* `align-left`: Align left
* `align-center`: Align center
* `align-right`: Align right
* `heading`: Heading (`<h1>`)
* `subheading`: Subheading (`<h2>`)
* `subheading3`: Subheading3 (`<h3>`)
* `subheading4`: Subheading4 (`<h4>`)
* `subheading5`: Subheading5 (`<h5>`)
* `paragraph`: Paragraph (`<p>`)
* `unordered-list`: Unordered list (`<ul>`)
* `ordered-list`: Ordered list (`<ol>`)
* `table`: Table
* `indent`: Indent
* `unindent`: Unindent
* `line-break`: Line break (`<br>`)
* `hr`: Horizontal rule (`<hr>`)
* `image`: Image upload, Media Library, and URL
* `video`: Video embed and HTML5 `<video>`
* `preformatted`: Preformatted (`<pre>`)

### Upgrading from 1.x to 2.x

* Minimum PHP version increased from `7.0` to `8.2` (`^8.2`).
* Targets OctoberCMS v4 and v5 (`System\Models\SettingModel` and Intervention Image v3 `Resizer::resize()` crop mode).
* Stay on `1.3.6` if you are running OctoberCMS v3 or PHP < 8.2.

### Development

Frontend source files live in `resources/ts/` and are bundled into `assets/contenteditor.js` using [Bun](https://bun.sh):

```bash
bun install
bun run typecheck
bun run lint
bun run build
bun test
php tests/php/run.php
```

### License

MIT. See [LICENCE.md](LICENCE.md).

*Inspired by [Editable plugin](https://octobercms.com/plugin/rainlab-editable) and powered by [ContentTools](https://getcontenttools.com) v1.6.16.*
