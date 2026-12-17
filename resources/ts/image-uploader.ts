import type {
    ContentToolsImageDialog,
    MediaFileEntry,
    MediaListResponse,
    RotateImageResponse,
    SaveImageResponse,
    UploadImageResponse,
} from './types';
import {
    extractAltFromUrl,
    getActiveBlockFolder,
    getCsrfToken,
    getEndpointUrl,
    isSafeImageUrl,
    isSvgPath,
} from './utils';

const FOLDER_ICON_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
const PARENT_ICON_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>';

interface SelectedImage {
    size: [number, number];
    alt: string;
    url: string;
    filePath?: string;
    isExternal?: boolean;
}

function attachCsrfHeader(xhr: XMLHttpRequest): void {
    const token = getCsrfToken();
    if (token && typeof xhr.setRequestHeader === 'function') {
        xhr.setRequestHeader('X-CSRF-TOKEN', token);
    }
}

export function imageUploader(dialog: ContentToolsImageDialog): void {
    let image: SelectedImage | null = null;
    let xhr: XMLHttpRequest | null = null;
    let xhrComplete: ((ev: Event) => void) | null = null;
    let xhrProgress: ((ev: ProgressEvent) => void) | null = null;
    let urlInput: HTMLInputElement | null = null;
    let urlButton: HTMLDivElement | null = null;
    let mediaButton: HTMLDivElement | null = null;
    let mediaBrowser: HTMLDivElement | null = null;
    let currentFolder: string | null = null;
    let urlLoadToken = 0;
    let mediaOpen = false;
    let mediaRequestToken = 0;

    function resetExternalState(): void {
        urlLoadToken += 1;
        const domEl = dialog.domElement();
        if (domEl) {
            ContentEdit.removeCSSClass(domEl, 'ct-image-dialog--external');
            ContentEdit.removeCSSClass(domEl, 'ct-image-dialog--vector');
        }
        if (urlInput) {
            urlInput.value = '';
        }
        if (urlButton) {
            ContentEdit.addCSSClass(urlButton, 'ct-control--muted');
        }
    }

    function applyVectorState(filePath?: string): void {
        const domEl = dialog.domElement();
        if (!domEl) {
            return;
        }
        if (isSvgPath(filePath)) {
            ContentEdit.addCSSClass(domEl, 'ct-image-dialog--vector');
        } else {
            ContentEdit.removeCSSClass(domEl, 'ct-image-dialog--vector');
        }
    }

    function rotateImage(direction: 'CCW' | 'CW'): void {
        if (!image || image.isExternal || !image.filePath || isSvgPath(image.filePath)) {
            return;
        }

        xhrComplete = (readyEv: Event) => {
            const target = readyEv.target as XMLHttpRequest;
            if (parseInt(String(target.readyState), 10) !== 4) {
                return;
            }

            xhr = null;
            xhrComplete = null;
            dialog.busy(false);

            if (parseInt(String(target.status), 10) === 200) {
                const response = JSON.parse(target.responseText) as RotateImageResponse;
                if (response.errors) {
                    new ContentTools.FlashUI('no');
                } else if (image) {
                    image = {
                        ...image,
                        size: response.size,
                        url: response.url,
                        filePath: response.filePath,
                    };
                    dialog.populate(image.url, image.size);
                }
            } else {
                new ContentTools.FlashUI('no');
            }
        };

        dialog.busy(true);

        const formData = new FormData();
        formData.append('filePath', image.filePath);
        formData.append('direction', direction);

        xhr = new XMLHttpRequest();
        xhr.addEventListener('readystatechange', xhrComplete);
        xhr.open('POST', getEndpointUrl('/image/rotate'), true);
        attachCsrfHeader(xhr);
        xhr.send(formData);
    }

    function closeMediaBrowser(): void {
        mediaRequestToken += 1;
        mediaOpen = false;
        if (mediaBrowser?.parentNode) {
            mediaBrowser.parentNode.removeChild(mediaBrowser);
        }
        const domEl = dialog.domElement();
        if (domEl) {
            ContentEdit.removeCSSClass(domEl, 'ct-image-dialog--media');
        }
    }

    function loadImageFromUrl(rawUrl: string): void {
        const url = (rawUrl || '').trim();
        if (!isSafeImageUrl(url)) {
            new ContentTools.FlashUI('no');
            return;
        }

        closeMediaBrowser();
        urlLoadToken += 1;
        const token = urlLoadToken;
        dialog.busy(true);

        const probe = new Image();
        probe.onload = () => {
            if (token !== urlLoadToken || !dialog.isMounted()) {
                return;
            }
            dialog.busy(false);

            const width = probe.naturalWidth || probe.width;
            const height = probe.naturalHeight || probe.height;
            if (!width || !height) {
                new ContentTools.FlashUI('no');
                return;
            }

            image = {
                size: [width, height],
                alt: extractAltFromUrl(url),
                url,
                isExternal: true,
            };
            const domEl = dialog.domElement();
            if (domEl) {
                ContentEdit.addCSSClass(domEl, 'ct-image-dialog--external');
            }
            dialog.populate(image.url, image.size);
        };
        probe.onerror = () => {
            if (token !== urlLoadToken || !dialog.isMounted()) {
                return;
            }
            dialog.busy(false);
            new ContentTools.FlashUI('no');
        };
        probe.src = url;
    }

    function selectMediaFile(file: MediaFileEntry, thumbEl?: HTMLImageElement): void {
        mediaRequestToken += 1;
        const token = mediaRequestToken;

        const populateWithSize = (width: number, height: number): void => {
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
                filePath: file.path,
            };
            applyVectorState(file.path);
            dialog.populate(image.url, image.size);
        };

        if (thumbEl && thumbEl.complete && thumbEl.naturalWidth > 0 && thumbEl.naturalHeight > 0) {
            populateWithSize(thumbEl.naturalWidth, thumbEl.naturalHeight);
            return;
        }

        dialog.busy(true);
        const probe = new Image();
        probe.onload = () => {
            const width = probe.naturalWidth || probe.width;
            const height = probe.naturalHeight || probe.height;
            if (!width || !height) {
                if (token === mediaRequestToken && dialog.isMounted()) {
                    dialog.busy(false);
                    new ContentTools.FlashUI('no');
                }
                return;
            }
            populateWithSize(width, height);
        };
        probe.onerror = () => {
            if (token === mediaRequestToken && dialog.isMounted()) {
                dialog.busy(false);
                new ContentTools.FlashUI('no');
            }
        };
        probe.src = file.url;
    }

    function renderMediaBrowser(data: MediaListResponse): void {
        if (!mediaBrowser) {
            return;
        }

        while (mediaBrowser.firstChild) {
            mediaBrowser.removeChild(mediaBrowser.firstChild);
        }

        const header = document.createElement('div');
        header.setAttribute('class', 'ct-media-browser__header');

        const breadcrumbs = document.createElement('div');
        breadcrumbs.setAttribute('class', 'ct-media-browser__breadcrumbs');

        const rootCrumb = document.createElement('button');
        rootCrumb.setAttribute('type', 'button');
        rootCrumb.setAttribute('class', 'ct-media-browser__crumb');
        rootCrumb.textContent = ContentEdit._('Media');
        rootCrumb.addEventListener('click', () => loadMediaFolder('/'));
        breadcrumbs.appendChild(rootCrumb);

        const folderPath = data.folder || '/';
        if (folderPath !== '/') {
            const parts = folderPath.replace(/^\/+|\/+$/g, '').split('/');
            let accum = '';
            for (const part of parts) {
                accum += `/${part}`;
                const targetPath = accum;

                const sep = document.createElement('span');
                sep.setAttribute('class', 'ct-media-browser__sep');
                sep.textContent = '/';
                breadcrumbs.appendChild(sep);

                const crumb = document.createElement('button');
                crumb.setAttribute('type', 'button');
                crumb.setAttribute('class', 'ct-media-browser__crumb');
                crumb.textContent = part;
                crumb.addEventListener('click', () => loadMediaFolder(targetPath));
                breadcrumbs.appendChild(crumb);
            }
        }
        header.appendChild(breadcrumbs);

        const closeBtn = document.createElement('button');
        closeBtn.setAttribute('type', 'button');
        closeBtn.setAttribute('class', 'ct-media-browser__close');
        closeBtn.textContent = '×';
        closeBtn.setAttribute('title', ContentEdit._('Close'));
        closeBtn.addEventListener('click', () => closeMediaBrowser());
        header.appendChild(closeBtn);
        mediaBrowser.appendChild(header);

        const grid = document.createElement('div');
        grid.setAttribute('class', 'ct-media-browser__grid');

        if (data.parent !== null && data.parent !== undefined) {
            const parentPath = data.parent;
            const parentTile = document.createElement('button');
            parentTile.setAttribute('type', 'button');
            parentTile.setAttribute('class', 'ct-media-browser__item ct-media-browser__item--folder');

            const parentIcon = document.createElement('div');
            parentIcon.setAttribute('class', 'ct-media-browser__folder-icon');
            parentIcon.innerHTML = PARENT_ICON_SVG;
            parentTile.appendChild(parentIcon);

            const parentLabel = document.createElement('div');
            parentLabel.setAttribute('class', 'ct-media-browser__label');
            parentLabel.textContent = '..';
            parentTile.appendChild(parentLabel);

            parentTile.addEventListener('click', () => loadMediaFolder(parentPath));
            grid.appendChild(parentTile);
        }

        const folders = data.folders || [];
        for (const folder of folders) {
            const tile = document.createElement('button');
            tile.setAttribute('type', 'button');
            tile.setAttribute('class', 'ct-media-browser__item ct-media-browser__item--folder');

            const icon = document.createElement('div');
            icon.setAttribute('class', 'ct-media-browser__folder-icon');
            icon.innerHTML = FOLDER_ICON_SVG;
            tile.appendChild(icon);

            const label = document.createElement('div');
            label.setAttribute('class', 'ct-media-browser__label');
            label.textContent = folder.name;
            label.setAttribute('title', folder.name);
            tile.appendChild(label);

            tile.addEventListener('click', () => loadMediaFolder(folder.path));
            grid.appendChild(tile);
        }

        const files = data.files || [];
        for (const file of files) {
            const tile = document.createElement('button');
            tile.setAttribute('type', 'button');
            tile.setAttribute('class', 'ct-media-browser__item ct-media-browser__item--image');

            const thumbWrap = document.createElement('div');
            thumbWrap.setAttribute('class', 'ct-media-browser__thumb');

            const thumb = document.createElement('img');
            thumb.setAttribute('src', file.url);
            thumb.setAttribute('alt', file.name);
            thumb.setAttribute('loading', 'lazy');
            thumbWrap.appendChild(thumb);
            tile.appendChild(thumbWrap);

            const label = document.createElement('div');
            label.setAttribute('class', 'ct-media-browser__label');
            label.textContent = file.name;
            label.setAttribute('title', file.name);
            tile.appendChild(label);

            tile.addEventListener('click', () => selectMediaFile(file, thumb));
            grid.appendChild(tile);
        }

        if (!folders.length && !files.length) {
            const empty = document.createElement('div');
            empty.setAttribute('class', 'ct-media-browser__empty');
            empty.textContent = ContentEdit._('No images in this folder');
            grid.appendChild(empty);
        }

        mediaBrowser.appendChild(grid);
    }

    function loadMediaFolder(folder?: string | null): void {
        mediaRequestToken += 1;
        const token = mediaRequestToken;

        let url = getEndpointUrl('/media/list');
        if (folder !== undefined && folder !== null && folder !== '') {
            url += `?folder=${encodeURIComponent(folder)}`;
        }

        dialog.busy(true);
        const req = new XMLHttpRequest();
        req.addEventListener('readystatechange', (ev: Event) => {
            const target = ev.target as XMLHttpRequest;
            if (parseInt(String(target.readyState), 10) !== 4) {
                return;
            }
            if (token !== mediaRequestToken || !dialog.isMounted()) {
                return;
            }
            dialog.busy(false);

            if (parseInt(String(target.status), 10) === 200) {
                try {
                    const data = JSON.parse(target.responseText) as MediaListResponse;
                    currentFolder = data.folder || '/';
                    mediaOpen = true;
                    if (!mediaBrowser) {
                        mediaBrowser = document.createElement('div');
                        mediaBrowser.setAttribute('class', 'ct-media-browser');
                    }
                    if (dialog._domView && mediaBrowser.parentNode !== dialog._domView) {
                        dialog._domView.appendChild(mediaBrowser);
                    }
                    const domEl = dialog.domElement();
                    if (domEl) {
                        ContentEdit.addCSSClass(domEl, 'ct-image-dialog--media');
                    }
                    renderMediaBrowser(data);
                } catch {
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
    dialog.addEventListener('imageuploader.mount', () => {
        currentFolder = getActiveBlockFolder();
        const leftGroup = dialog._domControls?.querySelector('.ct-control-group--left');
        if (!leftGroup) {
            return;
        }

        mediaButton = ContentTools.DialogUI.createDiv(['ct-control', 'ct-control--text', 'ct-control--media']);
        mediaButton.textContent = ContentEdit._('Media Library');
        leftGroup.appendChild(mediaButton);

        mediaButton.addEventListener('click', (ev: Event) => {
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
        urlInput.setAttribute('placeholder', `${ContentEdit._('Paste image URL')}...`);
        leftGroup.appendChild(urlInput);

        urlButton = ContentTools.DialogUI.createDiv([
            'ct-control',
            'ct-control--text',
            'ct-control--url',
            'ct-control--muted',
        ]);
        urlButton.textContent = ContentEdit._('Load');
        leftGroup.appendChild(urlButton);

        urlInput.addEventListener('input', () => {
            if (!urlInput || !urlButton) {
                return;
            }
            if (urlInput.value.trim()) {
                ContentEdit.removeCSSClass(urlButton, 'ct-control--muted');
            } else {
                ContentEdit.addCSSClass(urlButton, 'ct-control--muted');
            }
        });

        urlInput.addEventListener('keypress', (ev: KeyboardEvent) => {
            if ((ev.key === 'Enter' || ev.keyCode === 13) && urlInput) {
                ev.preventDefault();
                loadImageFromUrl(urlInput.value);
            }
        });

        urlButton.addEventListener('click', (ev: Event) => {
            ev.preventDefault();
            if (!urlButton || !urlInput) {
                return;
            }
            const cssClass = urlButton.getAttribute('class') || '';
            if (!cssClass.includes('ct-control--muted')) {
                loadImageFromUrl(urlInput.value);
            }
        });
    });

    dialog.addEventListener('imageuploader.unmount', () => {
        closeMediaBrowser();
        urlLoadToken += 1;
        urlInput = null;
        urlButton = null;
        mediaButton = null;
        mediaBrowser = null;
        currentFolder = null;
    });

    // Image upload cancel
    dialog.addEventListener('imageuploader.cancelUpload', () => {
        if (xhr) {
            if (xhrProgress) {
                xhr.upload.removeEventListener('progress', xhrProgress);
            }
            if (xhrComplete) {
                xhr.removeEventListener('readystatechange', xhrComplete);
            }
            xhr.abort();
        }
        dialog.state('empty');
    });

    // Image clear
    dialog.addEventListener('imageuploader.clear', () => {
        resetExternalState();
        closeMediaBrowser();
        dialog.clear();
        image = null;
    });

    // Image rotate
    dialog.addEventListener('imageuploader.rotateccw', () => {
        rotateImage('CCW');
    });

    dialog.addEventListener('imageuploader.rotatecw', () => {
        rotateImage('CW');
    });

    // Image upload
    dialog.addEventListener<{ file: Blob }>('imageuploader.fileready', (ev) => {
        const uploadFolder = mediaOpen ? currentFolder : getActiveBlockFolder();
        closeMediaBrowser();
        resetExternalState();

        const file = ev.detail().file;

        xhrProgress = (progressEv: ProgressEvent) => {
            if (progressEv.total > 0) {
                dialog.progress((progressEv.loaded / progressEv.total) * 100);
            }
        };

        xhrComplete = (readyEv: Event) => {
            const target = readyEv.target as XMLHttpRequest;
            if (parseInt(String(target.readyState), 10) !== 4) {
                return;
            }

            xhr = null;
            xhrProgress = null;
            xhrComplete = null;

            if (parseInt(String(target.status), 10) === 200) {
                const response = JSON.parse(target.responseText) as UploadImageResponse;
                if (response.errors) {
                    for (const k of Object.keys(response.errors)) {
                        console.log(response.errors[k]);
                    }
                    new ContentTools.FlashUI('no');
                } else {
                    image = {
                        size: response.size,
                        alt: response.filename,
                        url: response.url,
                        filePath: response.filePath,
                    };
                    applyVectorState(response.filePath);
                    dialog.populate(image.url, image.size);
                }
            } else {
                new ContentTools.FlashUI('no');
            }
        };

        dialog.state('uploading');
        dialog.progress(0);

        const formData = new FormData();
        formData.append('image', file);
        if (uploadFolder) {
            formData.append('folder', uploadFolder);
        }

        xhr = new XMLHttpRequest();
        xhr.upload.addEventListener('progress', xhrProgress);
        xhr.addEventListener('readystatechange', xhrComplete);
        xhr.open('POST', getEndpointUrl('/image/upload'), true);
        attachCsrfHeader(xhr);
        xhr.send(formData);
    });

    // Image save
    dialog.addEventListener('imageuploader.save', () => {
        if (!image) {
            return;
        }

        if (image.isExternal) {
            dialog.save(image.url, image.size, {
                alt: image.alt,
                'data-ce-max-width': image.size[0],
            });
            return;
        }

        xhrComplete = (readyEv: Event) => {
            const target = readyEv.target as XMLHttpRequest;
            if (parseInt(String(target.readyState), 10) !== 4) {
                return;
            }

            xhr = null;
            xhrComplete = null;
            dialog.busy(false);

            if (parseInt(String(target.status), 10) === 200) {
                const response = JSON.parse(target.responseText) as SaveImageResponse;
                dialog.save(response.filePath, response.size, {
                    alt: response.alt,
                    'data-ce-max-width': response.size[0],
                });
            } else {
                new ContentTools.FlashUI('no');
            }
        };

        dialog.busy(true);

        const formData = new FormData();
        formData.append('url', image.url);
        formData.append('filePath', image.filePath ?? '');
        formData.append('width', String(image.size[0]));
        formData.append('height', String(image.size[1]));
        formData.append('alt', image.alt);

        const cropRegion = dialog.cropRegion();
        if (cropRegion) {
            formData.append('crop', String(cropRegion));
        }

        xhr = new XMLHttpRequest();
        xhr.addEventListener('readystatechange', xhrComplete);
        xhr.open('POST', getEndpointUrl('/image/save'), true);
        attachCsrfHeader(xhr);
        xhr.send(formData);
    });
}
