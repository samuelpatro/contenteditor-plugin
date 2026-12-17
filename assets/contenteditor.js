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
    var image, xhr, xhrComplete, xhrProgress, urlInput, urlButton;
    var urlLoadToken = 0;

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

    function loadImageFromUrl(rawUrl) {
        var url = (rawUrl || '').trim();
        if (!isSafeImageUrl(url)) {
            new ContentTools.FlashUI('no');
            return;
        }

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

    // Mount URL input alongside Upload button
    dialog.addEventListener('imageuploader.mount', function () {
        var leftGroup = dialog._domControls && dialog._domControls.querySelector('.ct-control-group--left');
        if (!leftGroup) {
            return;
        }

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
        urlLoadToken += 1;
        urlInput = null;
        urlButton = null;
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
