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
* Save event
*/
editor.addEventListener('saved', function (ev) {

    this.busy(true);
    regions = ev.detail().regions;

    for (name in regions) {
        if (regions.hasOwnProperty(name)) {
            var component = document.querySelector('*[data-file="' + name + '"]').dataset.component; // check for component name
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
ContentEdit.Root.get().bind('focus', function (element) {
    var dataTools = element._parent._domElement.dataset.tools
    var tools;
    switch (dataTools) {
        case '':
        case undefined:
            tools = editor._toolbox._tools;
            break;
        case '*':
            tools = ContentTools.DEFAULT_TOOLS;
            break;
        default:
            tools = [dataTools ? dataTools.split(',') : ''];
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
* Image uploader
*/
function imageUploader(dialog) {
    var image, xhr, xhrComplete, xhrProgress, mediaButton, mediaBrowser, currentFolder;
    var mediaOpen = false;
    var mediaRequestToken = 0;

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

    function selectMediaFile(file, thumbEl) {
        mediaRequestToken += 1;
        var token = mediaRequestToken;

        function populateWithSize(width, height) {
            if (token !== mediaRequestToken || !dialog.isMounted()) {
                return;
            }
            dialog.busy(false);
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
    });

    dialog.addEventListener('imageuploader.unmount', function () {
        closeMediaBrowser();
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
