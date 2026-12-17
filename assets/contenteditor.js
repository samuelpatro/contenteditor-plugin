/*
* Load ContentTools
*/
var editor = ContentTools.EditorApp.get();
editor.init(
    '[data-editable], [data-fixture]',
    'data-file',
    function (domElement) {
        return domElement.hasAttribute('data-fixture');
    }
);

var siteUrl = document.location.origin; // get site url for requests

ContentTools.RESTRICTED_ATTRIBUTES['*'] = []; // allow style attribute on elements

// Change bold and italic default tags by WCAG2 accessibility guidelines
ContentTools.Tools.Bold.tagName = 'strong';
ContentTools.Tools.Italic.tagName = 'em';

/*
* Allow empty paragraphs
*/
var emptyParagraphsEnabled = false;
function enableEmptyParagraphs() {
    if (emptyParagraphsEnabled) {
        return;
    }
    emptyParagraphsEnabled = true;

    var originalBlur = ContentEdit.Text.prototype.blur;
    ContentEdit.Text.prototype.blur = function () {
        if (this.tagName() === 'p' && !this.isFixed()) {
            if (this.isMounted()) {
                this._syncContent();
                if (!document.documentMode && !/Edge/.test(navigator.userAgent)) {
                    this._domElement.blur();
                }
                this._domElement.removeAttribute('contenteditable');
            }
            return ContentEdit.Element.prototype.blur.call(this);
        }
        return originalBlur.call(this);
    };

    var originalKeyReturn = ContentEdit.Text.prototype._keyReturn;
    ContentEdit.Text.prototype._keyReturn = function (ev) {
        if (this.tagName() !== 'p' || this.isFixed()) {
            return originalKeyReturn.call(this, ev);
        }

        ev.preventDefault();

        var selection = ContentSelect.Range.query(this._domElement);
        var tip = this.content.substring(0, selection.get()[0]);
        var tail = this.content.substring(selection.get()[1]);

        if (ev.shiftKey ^ ContentEdit.PREFER_LINE_BREAKS) {
            var insertAt = selection.get()[0];
            var lineBreakStr = '<br>';
            if (this.content.length() === insertAt) {
                if (this.content.length() === 0 || !this.content.characters[insertAt - 1].isTag('br')) {
                    lineBreakStr = '<br><br>';
                }
            }
            this.content = this.content.insert(
                insertAt,
                new HTMLString.String(lineBreakStr, true),
                true
            );
            this.updateInnerHTML();
            insertAt += 1;
            selection = new ContentSelect.Range(insertAt, insertAt);
            selection.select(this.domElement());
            this.taint();
            return;
        }

        if (this.can('spawn')) {
            this.content = tip.trim();
            this.updateInnerHTML();

            var element = new this.constructor('p', {}, tail.trim());
            this.parent().attach(element, this.parent().children.indexOf(this) + 1);
            element.focus();
            selection = new ContentSelect.Range(0, 0);
            selection.select(element.domElement());
            this.taint();
        }
    };

    var originalHtml = ContentEdit.Text.prototype.html;
    ContentEdit.Text.prototype.html = function (indent) {
        if (this.tagName() === 'p' && !this.isFixed()) {
            if (indent == null) {
                indent = '';
            }
            if (!this._lastCached || this._lastCached < this._modified) {
                var content = ContentEdit.TRIM_WHITESPACE
                    ? this.content.copy().trim()
                    : this.content.copy();
                content.optimize();
                this._lastCached = Date.now();
                this._cached = content.html();
            }
            var le = ContentEdit.LINE_ENDINGS;
            var attrs = this._attributesToString();
            var keepEmpty = !this.parent() || this.parent().children.length > 1;
            var inner = this._cached || (keepEmpty ? '<br>' : '');
            return '' + indent + '<' + this._tagName + attrs + '>' + le +
                indent + ContentEdit.INDENT + inner + le +
                indent + '</' + this._tagName + '>';
        }
        return originalHtml.call(this, indent);
    };
}

/*
* Save event
*/
function findRegionElement(fileName) {
    var elements = document.querySelectorAll('[data-file]');
    for (var i = 0; i < elements.length; i++) {
        if (elements[i].getAttribute('data-file') === fileName) {
            return elements[i];
        }
    }
    return null;
}

editor.addEventListener('saved', function (ev) {

    this.busy(true);
    var regions = ev.detail().regions;

    for (var name in regions) {
        if (regions.hasOwnProperty(name)) {
            var regionElement = findRegionElement(name);
            if (!regionElement) {
                continue;
            }
            var component = regionElement.dataset.component; // check for component name
            oc.ajax(component, {
                data: {
                    file: name,
                    content: regions[name]
                }
            });
        }
    }

    new ContentTools.FlashUI('ok');
    setTimeout(function () {
        editor.busy(false);
    }, 600);

});

/*
* Fixture focus
*/
var defaultTools = null;
ContentEdit.Root.get().bind('focus', function (element) {
    if (!element || typeof element.closest !== 'function') {
        return;
    }

    if (defaultTools === null) {
        defaultTools = editor.toolbox().tools();
    }

    var region = element.closest(function (node) {
        return node.type() === 'Region' || node.type() === 'Fixture';
    });
    var dataTools = region && region.domElement() ? region.domElement().dataset.tools : undefined;
    if (typeof dataTools === 'string') {
        dataTools = dataTools.trim();
    }

    var tools;
    switch (dataTools) {
        case '':
        case undefined:
            tools = defaultTools;
            break;
        case '*':
            tools = ContentTools.DEFAULT_TOOLS;
            break;
        default:
            tools = [dataTools.split(',').map(function (tool) {
                return tool.trim();
            }).filter(Boolean)];
    }
    if (element.isFixed()) tools = dataTools !== '*' ? tools : [['undo', 'redo', 'remove']];
    if (editor.toolbox().tools() !== tools) editor.toolbox().tools(tools);
});

/*
* Predefined tools
*/
var __hasProp = {}.hasOwnProperty;
var __extends = function (child, parent) {
    for (var key in parent) {
        if (__hasProp.call(parent, key))
            child[key] = parent[key];
    }

    function ctor() {
        this.constructor = child;
    }

    ctor.prototype = parent.prototype;

    child.prototype = new ctor();
    child.__super__ = parent.prototype;

    return child;
};

ContentTools.Tools.Subheading3 = (function (_super) {
    __extends(Subheading3, _super);

    function Subheading3() {
        return Subheading3.__super__.constructor.apply(this, arguments);
    }

    ContentTools.ToolShelf.stow(Subheading3, 'subheading3');
    Subheading3.label = 'Subheading3';
    Subheading3.icon = 'subheading3';
    Subheading3.tagName = 'h3';

    return Subheading3;

})(ContentTools.Tools.Heading);

ContentTools.Tools.Subheading4 = (function (_super) {
    __extends(Subheading4, _super);

    function Subheading4() {
        return Subheading4.__super__.constructor.apply(this, arguments);
    }

    ContentTools.ToolShelf.stow(Subheading4, 'subheading4');
    Subheading4.label = 'Subheading4';
    Subheading4.icon = 'subheading4';
    Subheading4.tagName = 'h4';

    return Subheading4;

})(ContentTools.Tools.Heading);

ContentTools.Tools.Subheading5 = (function (_super) {
    __extends(Subheading5, _super);

    function Subheading5() {
        return Subheading5.__super__.constructor.apply(this, arguments);
    }

    ContentTools.ToolShelf.stow(Subheading5, 'subheading5');
    Subheading5.label = 'Subheading5';
    Subheading5.icon = 'subheading5';
    Subheading5.tagName = 'h5';

    return Subheading5;

})(ContentTools.Tools.Heading);

ContentTools.Tools.Small = (function (_super) {
    __extends(Small, _super);

    function Small() {
        return Small.__super__.constructor.apply(this, arguments);
    }

    ContentTools.ToolShelf.stow(Small, 'small');
    Small.label = 'Small';
    Small.icon = 'small';
    Small.tagName = 'small';

    return Small;

})(ContentTools.Tools.Heading);

/*
* HTML5 video support in VideoDialog and Video tool
*/
function isSafeMediaUrl(url) {
    if (!url || typeof url !== 'string') {
        return false;
    }
    var trimmed = url.trim();
    if (!trimmed) {
        return false;
    }
    if (trimmed.indexOf('/') === 0) {
        return true;
    }
    return /^https?:\/\//i.test(trimmed);
}

function getHtml5VideoMimeType(url) {
    if (!url || typeof url !== 'string') {
        return null;
    }
    var cleanPath = url.trim().split('#')[0].split('?')[0].toLowerCase();
    var match = cleanPath.match(/\.([a-z0-9]+)$/);
    if (!match) {
        return null;
    }
    var mimeTypes = {
        mp4: 'video/mp4',
        m4v: 'video/mp4',
        webm: 'video/webm',
        ogv: 'video/ogg',
        ogg: 'video/ogg'
    };
    return mimeTypes[match[1]] || null;
}

(function () {
    var VideoDialog = ContentTools.VideoDialog;
    var originalMount = VideoDialog.prototype.mount;
    var originalPreview = VideoDialog.prototype.preview;
    var originalClearPreview = VideoDialog.prototype.clearPreview;
    var originalUnmount = VideoDialog.prototype.unmount;

    VideoDialog.prototype.mount = function () {
        this._html5ManuallyToggled = false;
        this._videoSize = null;
        var result = originalMount.call(this);

        this._domInput.setAttribute(
            'placeholder',
            ContentEdit._('Paste YouTube, Vimeo, or video file URL') + '...'
        );

        var toggleLabel = document.createElement('label');
        toggleLabel.setAttribute('class', 'ct-video-dialog__html5-toggle');

        this._domHtml5Toggle = document.createElement('input');
        this._domHtml5Toggle.setAttribute('type', 'checkbox');
        this._domHtml5Toggle.setAttribute('name', 'html5');

        toggleLabel.appendChild(this._domHtml5Toggle);
        toggleLabel.appendChild(document.createTextNode(' ' + ContentEdit._('HTML5')));

        this._domButton.parentNode.insertBefore(toggleLabel, this._domButton);

        var self = this;
        this._domHtml5Toggle.addEventListener('change', function () {
            self._html5ManuallyToggled = true;
            self._updateVideoPreview();
        });

        return result;
    };

    VideoDialog.prototype.clearPreview = function () {
        this._videoSize = null;
        return originalClearPreview.call(this);
    };

    VideoDialog.prototype.preview = function (url, options) {
        if (options && options.html5) {
            this.clearPreview();
            var video = document.createElement('video');
            video.setAttribute('controls', '');
            video.setAttribute('class', 'ct-video-dialog__video');

            var source = document.createElement('source');
            source.setAttribute('src', url);
            if (options.mimeType) {
                source.setAttribute('type', options.mimeType);
            }
            video.appendChild(source);

            var self = this;
            video.addEventListener('loadedmetadata', function () {
                if (video.videoWidth && video.videoHeight) {
                    self._videoSize = [video.videoWidth, video.videoHeight];
                }
            });

            this._domPreview = video;
            this._domView.appendChild(this._domPreview);
            return this._domPreview;
        }
        return originalPreview.call(this, url);
    };

    VideoDialog.prototype._updateVideoPreview = function () {
        var url = this._domInput.value.trim();
        if (!url || !isSafeMediaUrl(url)) {
            this.clearPreview();
            return;
        }

        var embedUrl = ContentTools.getEmbedVideoURL(url);
        var mimeType = getHtml5VideoMimeType(url);

        if (!this._html5ManuallyToggled && this._domHtml5Toggle) {
            if (mimeType) {
                this._domHtml5Toggle.checked = true;
            } else if (embedUrl) {
                this._domHtml5Toggle.checked = false;
            }
        }

        if (this._domHtml5Toggle && this._domHtml5Toggle.checked) {
            this.preview(url, { html5: true, mimeType: mimeType });
        } else if (embedUrl) {
            this.preview(embedUrl);
        } else {
            this.clearPreview();
        }
    };

    VideoDialog.prototype.save = function () {
        var url = this._domInput.value.trim();
        if (!url || !isSafeMediaUrl(url)) {
            return this.dispatchEvent(this.createEvent('save', { url: '' }));
        }

        var mimeType = getHtml5VideoMimeType(url);
        var isHtml5 = this._domHtml5Toggle
            ? (this._html5ManuallyToggled
                ? this._domHtml5Toggle.checked
                : (this._domHtml5Toggle.checked || Boolean(mimeType)))
            : Boolean(mimeType);

        if (isHtml5) {
            return this.dispatchEvent(this.createEvent('save', {
                url: url,
                html5: true,
                mimeType: mimeType,
                size: this._videoSize
            }));
        }

        var embedUrl = ContentTools.getEmbedVideoURL(url);
        return this.dispatchEvent(this.createEvent('save', {
            url: embedUrl || url,
            html5: false
        }));
    };

    VideoDialog.prototype.unmount = function () {
        this._domHtml5Toggle = null;
        this._videoSize = null;
        return originalUnmount.call(this);
    };

    VideoDialog.prototype._addDOMEventListeners = function () {
        ContentTools.DialogUI.prototype._addDOMEventListeners.call(this);
        var self = this;

        this._domInput.addEventListener('input', function (ev) {
            if (ev.target.value.trim()) {
                ContentEdit.removeCSSClass(self._domButton, 'ct-control--muted');
            } else {
                ContentEdit.addCSSClass(self._domButton, 'ct-control--muted');
                self._html5ManuallyToggled = false;
            }

            if (self._updatePreviewTimeout) {
                clearTimeout(self._updatePreviewTimeout);
            }
            self._updatePreviewTimeout = setTimeout(function () {
                self._updateVideoPreview();
            }, 500);
        });

        this._domInput.addEventListener('keypress', function (ev) {
            if (ev.keyCode === 13) {
                self.save();
            }
        });

        this._domButton.addEventListener('click', function (ev) {
            ev.preventDefault();
            var cssClass = self._domButton.getAttribute('class') || '';
            if (cssClass.indexOf('ct-control--muted') === -1) {
                self.save();
            }
        });
    };

    ContentTools.Tools.Video.apply = function (element, selection, callback) {
        var toolDetail = { tool: this, element: element, selection: selection };
        if (!this.dispatchEditorEvent('tool-apply', toolDetail)) {
            return;
        }

        if (element.storeState) {
            element.storeState();
        }

        var app = ContentTools.EditorApp.get();
        var modal = new ContentTools.ModalUI();
        var dialog = new ContentTools.VideoDialog();
        var self = this;

        dialog.addEventListener('cancel', function () {
            modal.hide();
            dialog.hide();
            if (element.restoreState) {
                element.restoreState();
            }
            callback(false);
        });

        dialog.addEventListener('save', function (ev) {
            var detail = ev.detail();
            var url = detail.url;
            var applied = Boolean(url);

            if (url) {
                var video;
                if (detail.html5) {
                    var width = (detail.size && detail.size[0]) || ContentTools.DEFAULT_VIDEO_WIDTH;
                    var height = (detail.size && detail.size[1]) || ContentTools.DEFAULT_VIDEO_HEIGHT;
                    var sourceAttrs = { src: url };
                    if (detail.mimeType) {
                        sourceAttrs.type = detail.mimeType;
                    }
                    video = new ContentEdit.Video(
                        'video',
                        {
                            controls: '',
                            height: height,
                            width: width
                        },
                        [sourceAttrs]
                    );
                } else {
                    video = new ContentEdit.Video(
                        'iframe',
                        {
                            frameborder: 0,
                            height: ContentTools.DEFAULT_VIDEO_HEIGHT,
                            src: url,
                            width: ContentTools.DEFAULT_VIDEO_WIDTH
                        }
                    );
                }

                var insertAt = self._insertAt(element);
                var node = insertAt[0];
                var index = insertAt[1];
                node.parent().attach(video, index);
                video.focus();
            } else if (element.restoreState) {
                element.restoreState();
            }

            modal.hide();
            dialog.hide();
            callback(applied);
            if (applied) {
                self.dispatchEditorEvent('tool-applied', toolDetail);
            }
        });

        app.attach(modal);
        app.attach(dialog);
        modal.show();
        dialog.show();
    };
})();

/*
* Image uploader
*/
function isSafeImageUrl(url) {
    if (!url || typeof url !== 'string') {
        return false;
    }
    var trimmed = url.trim();
    if (!trimmed || /[\s"'<>]/.test(trimmed)) {
        return false;
    }
    if (trimmed.indexOf('/') === 0) {
        return true;
    }
    return /^https?:\/\//i.test(trimmed);
}

function extractAltFromUrl(url) {
    var cleanPath = url.trim().split('#')[0].split('?')[0];
    var segments = cleanPath.split('/');
    var filename = segments[segments.length - 1] || '';
    try {
        return decodeURIComponent(filename);
    } catch (e) {
        return filename;
    }
}

function imageUploader(dialog) {
    var image, xhr, xhrComplete, xhrProgress, urlInput, urlButton, mediaButton, mediaBrowser, currentFolder;
    var urlLoadToken = 0;
    var mediaOpen = false;
    var mediaRequestToken = 0;

    function resetExternalState() {
        urlLoadToken += 1;
        if (dialog.domElement()) {
            ContentEdit.removeCSSClass(dialog.domElement(), 'ct-image-dialog--external');
        }
        if (urlInput) {
            urlInput.value = '';
        }
        if (urlButton) {
            ContentEdit.addCSSClass(urlButton, 'ct-control--muted');
        }
    }

    function closeMediaBrowser() {
        mediaRequestToken += 1;
        mediaOpen = false;
        if (mediaBrowser && mediaBrowser.parentNode) {
            mediaBrowser.parentNode.removeChild(mediaBrowser);
        }
        if (dialog.domElement()) {
            ContentEdit.removeCSSClass(dialog.domElement(), 'ct-image-dialog--media');
        }
    }

    function loadImageFromUrl(rawUrl) {
        var url = (rawUrl || '').trim();
        if (!isSafeImageUrl(url)) {
            new ContentTools.FlashUI('no');
            return;
        }

        closeMediaBrowser();
        urlLoadToken += 1;
        var token = urlLoadToken;
        dialog.busy(true);

        var probe = new Image();
        probe.onload = function () {
            if (token !== urlLoadToken || !dialog.isMounted()) {
                return;
            }
            dialog.busy(false);

            var width = probe.naturalWidth || probe.width;
            var height = probe.naturalHeight || probe.height;
            if (!width || !height) {
                new ContentTools.FlashUI('no');
                return;
            }

            image = {
                size: [width, height],
                alt: extractAltFromUrl(url),
                url: url,
                isExternal: true
            };
            ContentEdit.addCSSClass(dialog.domElement(), 'ct-image-dialog--external');
            dialog.populate(image.url, image.size);
        };
        probe.onerror = function () {
            if (token !== urlLoadToken || !dialog.isMounted()) {
                return;
            }
            dialog.busy(false);
            new ContentTools.FlashUI('no');
        };
        probe.src = url;
    }

    function selectMediaFile(file, thumbEl) {
        mediaRequestToken += 1;
        var token = mediaRequestToken;

        function populateWithSize(width, height) {
            if (token !== mediaRequestToken || !dialog.isMounted()) {
                return;
            }
            dialog.busy(false);
            resetExternalState();
            closeMediaBrowser();
            image = {
                size: [width, height],
                alt: file.name,
                url: file.url,
                filePath: file.path
            };
            dialog.populate(image.url, image.size);
        }

        if (thumbEl && thumbEl.complete && thumbEl.naturalWidth > 0 && thumbEl.naturalHeight > 0) {
            populateWithSize(thumbEl.naturalWidth, thumbEl.naturalHeight);
            return;
        }

        dialog.busy(true);
        var probe = new Image();
        probe.onload = function () {
            var width = probe.naturalWidth || probe.width;
            var height = probe.naturalHeight || probe.height;
            if (!width || !height) {
                if (token === mediaRequestToken && dialog.isMounted()) {
                    dialog.busy(false);
                    new ContentTools.FlashUI('no');
                }
                return;
            }
            populateWithSize(width, height);
        };
        probe.onerror = function () {
            if (token === mediaRequestToken && dialog.isMounted()) {
                dialog.busy(false);
                new ContentTools.FlashUI('no');
            }
        };
        probe.src = file.url;
    }

    function renderMediaBrowser(data) {
        if (!mediaBrowser) {
            return;
        }

        while (mediaBrowser.firstChild) {
            mediaBrowser.removeChild(mediaBrowser.firstChild);
        }

        var header = document.createElement('div');
        header.setAttribute('class', 'ct-media-browser__header');

        var breadcrumbs = document.createElement('div');
        breadcrumbs.setAttribute('class', 'ct-media-browser__breadcrumbs');

        var rootCrumb = document.createElement('button');
        rootCrumb.setAttribute('type', 'button');
        rootCrumb.setAttribute('class', 'ct-media-browser__crumb');
        rootCrumb.textContent = ContentEdit._('Media');
        rootCrumb.addEventListener('click', function () {
            loadMediaFolder('/');
        });
        breadcrumbs.appendChild(rootCrumb);

        var folderPath = data.folder || '/';
        if (folderPath !== '/') {
            var parts = folderPath.replace(/^\/+|\/+$/g, '').split('/');
            var accum = '';
            for (var i = 0; i < parts.length; i++) {
                accum += '/' + parts[i];
                var sep = document.createElement('span');
                sep.setAttribute('class', 'ct-media-browser__sep');
                sep.textContent = '/';
                breadcrumbs.appendChild(sep);

                (function (targetPath, label) {
                    var crumb = document.createElement('button');
                    crumb.setAttribute('type', 'button');
                    crumb.setAttribute('class', 'ct-media-browser__crumb');
                    crumb.textContent = label;
                    crumb.addEventListener('click', function () {
                        loadMediaFolder(targetPath);
                    });
                    breadcrumbs.appendChild(crumb);
                })(accum, parts[i]);
            }
        }
        header.appendChild(breadcrumbs);

        var closeBtn = document.createElement('button');
        closeBtn.setAttribute('type', 'button');
        closeBtn.setAttribute('class', 'ct-media-browser__close');
        closeBtn.textContent = '×';
        closeBtn.setAttribute('title', ContentEdit._('Close'));
        closeBtn.addEventListener('click', function () {
            closeMediaBrowser();
        });
        header.appendChild(closeBtn);
        mediaBrowser.appendChild(header);

        var grid = document.createElement('div');
        grid.setAttribute('class', 'ct-media-browser__grid');

        if (data.parent !== null && data.parent !== undefined) {
            var parentTile = document.createElement('button');
            parentTile.setAttribute('type', 'button');
            parentTile.setAttribute('class', 'ct-media-browser__item ct-media-browser__item--folder');

            var parentIcon = document.createElement('div');
            parentIcon.setAttribute('class', 'ct-media-browser__folder-icon');
            parentIcon.textContent = '↑';
            parentTile.appendChild(parentIcon);

            var parentLabel = document.createElement('div');
            parentLabel.setAttribute('class', 'ct-media-browser__label');
            parentLabel.textContent = '..';
            parentTile.appendChild(parentLabel);

            parentTile.addEventListener('click', function () {
                loadMediaFolder(data.parent);
            });
            grid.appendChild(parentTile);
        }

        var folders = data.folders || [];
        for (var f = 0; f < folders.length; f++) {
            (function (folder) {
                var tile = document.createElement('button');
                tile.setAttribute('type', 'button');
                tile.setAttribute('class', 'ct-media-browser__item ct-media-browser__item--folder');

                var icon = document.createElement('div');
                icon.setAttribute('class', 'ct-media-browser__folder-icon');
                icon.textContent = '📁';
                tile.appendChild(icon);

                var label = document.createElement('div');
                label.setAttribute('class', 'ct-media-browser__label');
                label.textContent = folder.name;
                label.setAttribute('title', folder.name);
                tile.appendChild(label);

                tile.addEventListener('click', function () {
                    loadMediaFolder(folder.path);
                });
                grid.appendChild(tile);
            })(folders[f]);
        }

        var files = data.files || [];
        for (var j = 0; j < files.length; j++) {
            (function (file) {
                var tile = document.createElement('button');
                tile.setAttribute('type', 'button');
                tile.setAttribute('class', 'ct-media-browser__item ct-media-browser__item--image');

                var thumbWrap = document.createElement('div');
                thumbWrap.setAttribute('class', 'ct-media-browser__thumb');

                var thumb = document.createElement('img');
                thumb.setAttribute('src', file.url);
                thumb.setAttribute('alt', file.name);
                thumb.setAttribute('loading', 'lazy');
                thumbWrap.appendChild(thumb);
                tile.appendChild(thumbWrap);

                var label = document.createElement('div');
                label.setAttribute('class', 'ct-media-browser__label');
                label.textContent = file.name;
                label.setAttribute('title', file.name);
                tile.appendChild(label);

                tile.addEventListener('click', function () {
                    selectMediaFile(file, thumb);
                });
                grid.appendChild(tile);
            })(files[j]);
        }

        if (!folders.length && !files.length) {
            var empty = document.createElement('div');
            empty.setAttribute('class', 'ct-media-browser__empty');
            empty.textContent = ContentEdit._('No images in this folder');
            grid.appendChild(empty);
        }

        mediaBrowser.appendChild(grid);
    }

    function loadMediaFolder(folder) {
        mediaRequestToken += 1;
        var token = mediaRequestToken;

        var url = siteUrl + '/contenteditor/media/list';
        if (folder !== undefined && folder !== null && folder !== '') {
            url += '?folder=' + encodeURIComponent(folder);
        }

        dialog.busy(true);
        var req = new XMLHttpRequest();
        req.addEventListener('readystatechange', function (ev) {
            if (parseInt(ev.target.readyState, 10) !== 4) {
                return;
            }
            if (token !== mediaRequestToken || !dialog.isMounted()) {
                return;
            }
            dialog.busy(false);

            if (parseInt(ev.target.status, 10) === 200) {
                try {
                    var data = JSON.parse(ev.target.responseText);
                    currentFolder = data.folder || '/';
                    mediaOpen = true;
                    if (!mediaBrowser) {
                        mediaBrowser = document.createElement('div');
                        mediaBrowser.setAttribute('class', 'ct-media-browser');
                    }
                    if (mediaBrowser.parentNode !== dialog._domView) {
                        dialog._domView.appendChild(mediaBrowser);
                    }
                    ContentEdit.addCSSClass(dialog.domElement(), 'ct-image-dialog--media');
                    renderMediaBrowser(data);
                } catch (e) {
                    new ContentTools.FlashUI('no');
                }
            } else {
                new ContentTools.FlashUI('no');
            }
        });
        req.open('GET', url, true);
        req.send();
    }

    // Mount Media Library button and URL input alongside Upload button
    dialog.addEventListener('imageuploader.mount', function () {
        var leftGroup = dialog._domControls && dialog._domControls.querySelector('.ct-control-group--left');
        if (!leftGroup) {
            return;
        }

        mediaButton = ContentTools.DialogUI.createDiv([
            'ct-control',
            'ct-control--text',
            'ct-control--media'
        ]);
        mediaButton.textContent = ContentEdit._('Media Library');
        leftGroup.appendChild(mediaButton);

        mediaButton.addEventListener('click', function (ev) {
            ev.preventDefault();
            if (mediaOpen) {
                closeMediaBrowser();
            } else {
                loadMediaFolder(currentFolder);
            }
        });

        urlInput = document.createElement('input');
        urlInput.setAttribute('class', 'ct-image-dialog__url-input');
        urlInput.setAttribute('name', 'url');
        urlInput.setAttribute('type', 'text');
        urlInput.setAttribute('placeholder', ContentEdit._('Paste image URL') + '...');
        leftGroup.appendChild(urlInput);

        urlButton = ContentTools.DialogUI.createDiv([
            'ct-control',
            'ct-control--text',
            'ct-control--url',
            'ct-control--muted'
        ]);
        urlButton.textContent = ContentEdit._('Load');
        leftGroup.appendChild(urlButton);

        urlInput.addEventListener('input', function () {
            if (urlInput.value.trim()) {
                ContentEdit.removeCSSClass(urlButton, 'ct-control--muted');
            } else {
                ContentEdit.addCSSClass(urlButton, 'ct-control--muted');
            }
        });

        urlInput.addEventListener('keypress', function (ev) {
            if (ev.keyCode === 13) {
                ev.preventDefault();
                loadImageFromUrl(urlInput.value);
            }
        });

        urlButton.addEventListener('click', function (ev) {
            ev.preventDefault();
            var cssClass = urlButton.getAttribute('class') || '';
            if (cssClass.indexOf('ct-control--muted') === -1) {
                loadImageFromUrl(urlInput.value);
            }
        });
    });

    dialog.addEventListener('imageuploader.unmount', function () {
        closeMediaBrowser();
        urlLoadToken += 1;
        urlInput = null;
        urlButton = null;
        mediaButton = null;
        mediaBrowser = null;
        currentFolder = null;
    });


    // Image rotate
    // function rotateImage(direction) {
    //     var formData;

    //     xhrComplete = function (event) {
    //         var response;
    //         if (parseInt(event.target.readyState) !== 4) return;

    //         xhr = null;
    //         xhrComplete = null;
    //         dialog.busy(false);

    //         if (parseInt(event.target.status) === 200) {
    //             response = JSON.parse(event.target.responseText);
    //             if (response.errors) {
    //                 for (var k in response.errors) console.log(response.errors[k]);
    //                 new ContentTools.FlashUI('no');
    //             }
    //             else {
    //                 image = {
    //                     size: response.size,
    //                     url: response.url + '?_ignore=' + Date.now()
    //                 };
    //                 dialog.populate(image.url, image.size);
    //             }
    //         } else {
    //             new ContentTools.FlashUI('no');
    //         }
    //     };

    //     dialog.busy(true);

    //     formData = new FormData();
    //     formData.append('url', image.url);
    //     formData.append('direction', direction);

    //     xhr = new XMLHttpRequest();
    //     xhr.addEventListener('readystatechange', xhrComplete);
    //     xhr.open('POST', siteUrl+'/contenteditor/image/rotate', true);
    //     xhr.send(formData);
    // }

    // Image upload cancel
    dialog.addEventListener('imageuploader.cancelUpload', function () {
        // Stop the upload
        if (xhr) {
            xhr.upload.removeEventListener('progress', xhrProgress);
            xhr.removeEventListener('readystatechange', xhrComplete);
            xhr.abort();
        }

        // Set the dialog to empty
        dialog.state('empty');
    });

    // Image clear
    dialog.addEventListener('imageuploader.clear', function () {
        resetExternalState();
        closeMediaBrowser();
        dialog.clear();
        image = null;
    });

    // dialog.addEventListener('imageuploader.rotateccw', function () {
    //     rotateImage('CCW');
    // });

    // dialog.addEventListener('imageuploader.rotatecw', function () {
    //     rotateImage('CW');
    // });

    // Image upload
    dialog.addEventListener('imageuploader.fileready', function (ev) {
        var uploadFolder = mediaOpen ? currentFolder : null;
        closeMediaBrowser();
        resetExternalState();

        // Upload a file to the server
        var formData;
        var file = ev.detail().file;

        // Define functions to handle upload progress and completion
        xhrProgress = function (ev) {
            // Set the progress for the upload
            dialog.progress((ev.loaded / ev.total) * 100);
        }

        xhrComplete = function (ev) {
            var response;

            // Check the request is complete
            if (ev.target.readyState != 4) {
                return;
            }

            // Clear the request
            xhr = null
            xhrProgress = null
            xhrComplete = null

            // Handle the result of the upload
            if (parseInt(ev.target.status) == 200) {
                response = JSON.parse(ev.target.responseText);
                if (response.errors) {
                    for (var k in response.errors) console.log(response.errors[k]);
                    new ContentTools.FlashUI('no');
                } else {
                    image = {
                        size: response.size,
                        alt: response.filename,
                        url: response.url,
                        filePath: response.filePath
                    };
                    dialog.populate(image.url, image.size);
                }
            } else {
                new ContentTools.FlashUI('no');
            }
        }

        // Set the dialog state to uploading and reset the progress bar to 0
        dialog.state('uploading');
        dialog.progress(0);

        // Build the form data to post to the server
        formData = new FormData();
        formData.append('image', file);
        if (uploadFolder) {
            formData.append('folder', uploadFolder);
        }

        // Make the request
        xhr = new XMLHttpRequest();
        xhr.upload.addEventListener('progress', xhrProgress);
        xhr.addEventListener('readystatechange', xhrComplete);
        xhr.open('POST', siteUrl + '/contenteditor/image/upload', true);
        xhr.send(formData);
    });

    // Image save
    dialog.addEventListener('imageuploader.save', function () {
        var crop, cropRegion, formData;

        if (!image) {
            return;
        }

        if (image.isExternal) {
            dialog.save(
                image.url,
                image.size,
                {
                    'alt': image.alt,
                    'data-ce-max-width': image.size[0]
                }
            );
            return;
        }

        // Define a function to handle the request completion
        xhrComplete = function (ev) {
            // Check the request is complete
            if (ev.target.readyState !== 4) {
                return;
            }

            // Clear the request
            xhr = null
            xhrComplete = null

            // Free the dialog from its busy state
            dialog.busy(false);

            // Handle the result of the rotation
            if (parseInt(ev.target.status) === 200) {
                // Unpack the response (from JSON)
                var response = JSON.parse(ev.target.responseText);

                // Trigger the save event against the dialog with details of the
                // image to be inserted.
                dialog.save(
                    response.filePath,
                    response.size,
                    {
                        'alt': response.alt,
                        'data-ce-max-width': response.size[0],
                    });

            } else {
                // The request failed, notify the user
                new ContentTools.FlashUI('no');
            }
        }

        // Set the dialog to busy while the rotate is performed
        dialog.busy(true);

        // Build the form data to post to the server
        formData = new FormData();
        formData.append('url', image.url);
        formData.append('filePath', image.filePath);
        formData.append('width', image.size[0]);
        formData.append('height', image.size[1]);
        formData.append('alt', image.alt);

        // Check if a crop region has been defined by the user
        if (dialog.cropRegion()) {
            formData.append('crop', dialog.cropRegion());
        }

        // Make the request
        xhr = new XMLHttpRequest();
        xhr.addEventListener('readystatechange', xhrComplete);
        xhr.open('POST', siteUrl + '/contenteditor/image/save', true);
        xhr.send(formData);
    });

}
ContentTools.IMAGE_UPLOADER = imageUploader;
