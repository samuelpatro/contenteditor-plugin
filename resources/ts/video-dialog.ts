import type { ContentEditNode, ContentToolsToolClass, ContentToolsVideoDialogInstance } from './types';
import { getHtml5VideoMimeType, isSafeMediaUrl } from './utils';

interface VideoSaveDetail {
    url: string;
    html5?: boolean;
    mimeType?: string | null;
    size?: [number, number] | null;
}

export function setupHtml5VideoSupport(): void {
    const VideoDialog = ContentTools.VideoDialog;
    const originalMount = VideoDialog.prototype.mount;
    const originalPreview = VideoDialog.prototype.preview;
    const originalClearPreview = VideoDialog.prototype.clearPreview;
    const originalUnmount = VideoDialog.prototype.unmount;

    VideoDialog.prototype.mount = function (this: ContentToolsVideoDialogInstance) {
        this._html5ManuallyToggled = false;
        this._videoSize = null;
        const result = originalMount.call(this);

        this._domInput.setAttribute(
            'placeholder',
            `${ContentEdit._('Paste YouTube, Vimeo, or video file URL')}...`
        );

        const toggleLabel = document.createElement('label');
        toggleLabel.setAttribute('class', 'ct-video-dialog__html5-toggle');

        this._domHtml5Toggle = document.createElement('input');
        this._domHtml5Toggle.setAttribute('type', 'checkbox');
        this._domHtml5Toggle.setAttribute('name', 'html5');

        toggleLabel.appendChild(this._domHtml5Toggle);
        toggleLabel.appendChild(document.createTextNode(` ${ContentEdit._('HTML5')}`));

        this._domButton.parentNode?.insertBefore(toggleLabel, this._domButton);

        this._domHtml5Toggle.addEventListener('change', () => {
            this._html5ManuallyToggled = true;
            this._updateVideoPreview();
        });

        return result;
    };

    VideoDialog.prototype.clearPreview = function (this: ContentToolsVideoDialogInstance) {
        this._videoSize = null;
        return originalClearPreview.call(this);
    };

    VideoDialog.prototype.preview = function (
        this: ContentToolsVideoDialogInstance,
        url: string,
        options?: { html5?: boolean; mimeType?: string | null }
    ) {
        if (options?.html5) {
            this.clearPreview();
            const video = document.createElement('video');
            video.setAttribute('controls', '');
            video.setAttribute('class', 'ct-video-dialog__video');

            const source = document.createElement('source');
            source.setAttribute('src', url);
            if (options.mimeType) {
                source.setAttribute('type', options.mimeType);
            }
            video.appendChild(source);

            video.addEventListener('loadedmetadata', () => {
                if (video.videoWidth && video.videoHeight) {
                    this._videoSize = [video.videoWidth, video.videoHeight];
                }
            });

            this._domPreview = video;
            this._domView.appendChild(this._domPreview);
            return this._domPreview;
        }
        return originalPreview.call(this, url);
    };

    VideoDialog.prototype._updateVideoPreview = function (this: ContentToolsVideoDialogInstance) {
        const url = this._domInput.value.trim();
        if (!url || !isSafeMediaUrl(url)) {
            this.clearPreview();
            return;
        }

        const embedUrl = ContentTools.getEmbedVideoURL(url);
        const mimeType = getHtml5VideoMimeType(url);

        if (!this._html5ManuallyToggled && this._domHtml5Toggle) {
            if (mimeType) {
                this._domHtml5Toggle.checked = true;
            } else if (embedUrl) {
                this._domHtml5Toggle.checked = false;
            }
        }

        if (this._domHtml5Toggle?.checked) {
            this.preview(url, { html5: true, mimeType });
        } else if (embedUrl) {
            this.preview(embedUrl);
        } else {
            this.clearPreview();
        }
    };

    VideoDialog.prototype.save = function (this: ContentToolsVideoDialogInstance) {
        const url = this._domInput.value.trim();
        if (!url || !isSafeMediaUrl(url)) {
            return this.dispatchEvent(this.createEvent('save', { url: '' }));
        }

        const mimeType = getHtml5VideoMimeType(url);
        const isHtml5 = this._domHtml5Toggle
            ? this._html5ManuallyToggled
                ? this._domHtml5Toggle.checked
                : this._domHtml5Toggle.checked || Boolean(mimeType)
            : Boolean(mimeType);

        if (isHtml5) {
            return this.dispatchEvent(
                this.createEvent('save', {
                    url,
                    html5: true,
                    mimeType,
                    size: this._videoSize,
                })
            );
        }

        const embedUrl = ContentTools.getEmbedVideoURL(url);
        return this.dispatchEvent(
            this.createEvent('save', {
                url: embedUrl || url,
                html5: false,
            })
        );
    };

    VideoDialog.prototype.unmount = function (this: ContentToolsVideoDialogInstance) {
        this._domHtml5Toggle = null;
        this._videoSize = null;
        return originalUnmount.call(this);
    };

    VideoDialog.prototype._addDOMEventListeners = function (this: ContentToolsVideoDialogInstance) {
        ContentTools.DialogUI.prototype._addDOMEventListeners.call(this);

        this._domInput.addEventListener('input', (ev: Event) => {
            const target = ev.target as HTMLInputElement;
            if (target.value.trim()) {
                ContentEdit.removeCSSClass(this._domButton, 'ct-control--muted');
            } else {
                ContentEdit.addCSSClass(this._domButton, 'ct-control--muted');
                this._html5ManuallyToggled = false;
            }

            if (this._updatePreviewTimeout) {
                clearTimeout(this._updatePreviewTimeout);
            }
            this._updatePreviewTimeout = setTimeout(() => {
                this._updateVideoPreview();
            }, 500);
        });

        this._domInput.addEventListener('keypress', (ev: KeyboardEvent) => {
            if (ev.key === 'Enter' || ev.keyCode === 13) {
                this.save();
            }
        });

        this._domButton.addEventListener('click', (ev: Event) => {
            ev.preventDefault();
            const cssClass = this._domButton.getAttribute('class') || '';
            if (!cssClass.includes('ct-control--muted')) {
                this.save();
            }
        });
    };

    ContentTools.Tools.Video.apply = function (
        this: ContentToolsToolClass,
        element: ContentEditNode,
        selection: unknown,
        callback: (applied: boolean) => void
    ) {
        const toolDetail = { tool: this, element, selection };
        if (!this.dispatchEditorEvent('tool-apply', toolDetail)) {
            return;
        }

        if (element.storeState) {
            element.storeState();
        }

        const app = ContentTools.EditorApp.get();
        const modal = new ContentTools.ModalUI();
        const dialog = new ContentTools.VideoDialog();

        dialog.addEventListener('cancel', () => {
            modal.hide();
            dialog.hide();
            if (element.restoreState) {
                element.restoreState();
            }
            callback(false);
        });

        dialog.addEventListener<VideoSaveDetail>('save', (ev) => {
            const detail = ev.detail();
            const url = detail.url;
            const applied = Boolean(url);

            if (url) {
                let video: ContentEditNode;
                if (detail.html5) {
                    const width = (detail.size && detail.size[0]) || ContentTools.DEFAULT_VIDEO_WIDTH;
                    const height = (detail.size && detail.size[1]) || ContentTools.DEFAULT_VIDEO_HEIGHT;
                    const sourceAttrs: Record<string, string> = { src: url };
                    if (detail.mimeType) {
                        sourceAttrs.type = detail.mimeType;
                    }
                    video = new ContentEdit.Video(
                        'video',
                        {
                            controls: '',
                            height,
                            width,
                        },
                        [sourceAttrs]
                    );
                } else {
                    video = new ContentEdit.Video('iframe', {
                        frameborder: 0,
                        height: ContentTools.DEFAULT_VIDEO_HEIGHT,
                        src: url,
                        width: ContentTools.DEFAULT_VIDEO_WIDTH,
                    });
                }

                const [node, index] = this._insertAt(element);
                node.parent()?.attach(video, index);
                video.focus();
            } else if (element.restoreState) {
                element.restoreState();
            }

            modal.hide();
            dialog.hide();
            callback(applied);
            if (applied) {
                this.dispatchEditorEvent('tool-applied', toolDetail);
            }
        });

        app.attach(modal);
        app.attach(dialog);
        modal.show();
        dialog.show();
    };
}
