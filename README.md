# <img src="http://octobercms.com/storage/app/uploads/public/579/a5b/cc1/thumb_5108_64x64_0_0_auto.png" width="60px" valign="center" alt="Content Editor for OctoberCMS"> Content Editor for OctoberCMS

Edit content from front-end.

http://octobercms.com/plugin/samuell-contenteditor

<img src="https://octobercms.com/storage/app/uploads/public/5e121f14dc10a304078423.png">

### Requirements

* OctoberCMS v4 or v5 (use v1.3.6 for OctoberCMS v3 and older PHP versions)
* PHP 8.2 or higher

### How to use it? It`s simple.

* Drop the Content Editor component to a CMS page.
* Check if you have `{% framework %}` and `{% scripts %}` inside layout for working ajax requests and `{% styles %}` for additional css
* Use this code in your page code and link the editor to a content file or set name to autocreate new file

*Simple example:*
```twig
{% component 'contenteditor' file="filename_in_content.htm" %}
```

##### Properties

* `file` - Content block filename to edit, optional. If it does not exist, it will autocreate on save (or on first render when `placeholder` is set).
* `fixture` - Fixed tag name for content block, useful for inline texts (headers, spans, etc.).
* `tools` - List of enabled tools, comma separated (for all default tools use `*`, or leave empty to use the tools configured in Content Editor Settings).
* `class` - CSS class or classes for the element, mostly useful for fixtures.
* `placeholder` - Initial text or HTML used to create the content file when it does not exist yet.

*Example:*
```twig
{% component 'contenteditor' file="filename_in_content.htm" fixture="h3" tools="bold,italic" class="my-class" placeholder="Initial heading" %}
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

* **Image dialog**: upload images directly to the configured Media Library folder (or to the currently open folder), browse existing images via the built-in **Media Library** picker with cropping support, or insert images directly by URL.
* **Video dialog**: paste a YouTube or Vimeo link for iframe embeds, or paste a direct HTML5 video URL (`.mp4`, `.m4v`, `.webm`, `.ogv`, `.ogg`) or toggle **HTML5** to insert a native `<video controls>` element.

##### Editor settings

In **Settings -> Content Editor Settings**, you can configure:

* **Buttons**: choose which ContentTools toolbar buttons are enabled by default.
* **Images folder name**: default Media Library folder for uploaded images.
* **Allow empty paragraphs**: opt-in setting to preserve empty `<p>` blocks for vertical spacing instead of detaching them on blur.
* **Multilingual file structure**: choose between filename suffix and locale folder layout when using RainLab.Translate.
* **Style palettes** and **Additional CSS**: define reusable CSS/LESS classes and allowed tags for editors.

##### Tools list

* `bold`           => Bold (strong)
* `italic`         => Italic (em)
* `link`           => Link (a)
* `small`          => Small (small)
* `align-left`     => Align left
* `align-center`   => Align center
* `align-right`    => Align right
* `heading`        => Heading (h1)
* `subheading`     => Subheading (h2)
* `subheading3`    => Subheading3 (h3)
* `subheading4`    => Subheading4 (h4)
* `subheading5`    => Subheading5 (h5)
* `paragraph`      => Paragraph (p)
* `unordered-list` => Unordered list (ul)
* `ordered-list`   => Ordered list (ol)
* `table`          => Table
* `indent`         => Indent
* `unindent`       => Unindent
* `line-break`     => Line-break (br)
* `image`          => Image upload
* `video`          => Video
* `preformatted`   => Preformatted (pre)

*Inspired by [Editable plugin](http://octobercms.com/plugin/rainlab-editable) and using Content tools editor http://getcontenttools.com.*
