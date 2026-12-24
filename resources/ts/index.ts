import './types';
import { enableEmptyParagraphs } from './empty-paragraphs';
import { imageUploader } from './image-uploader';
import { registerCustomTools } from './tools';
import { findRegionElement, parseDataTools, setActiveBlockFolder, unwrapFixtureHtml } from './utils';
import { setupHtml5VideoSupport } from './video-dialog';

function applyEditorTranslations(locale?: string, translations?: Record<string, string>): void {
    if (!locale || !translations || typeof ContentEdit.addTranslations !== 'function') {
        return;
    }
    ContentEdit.addTranslations(locale, translations);
    ContentEdit.LANGUAGE = locale;
}

if (typeof window !== 'undefined' && window.contentEditorConfig) {
    applyEditorTranslations(window.contentEditorConfig.locale, window.contentEditorConfig.translations);
}

/*
 * Load ContentTools
 */
const editor = ContentTools.EditorApp.get();
editor.init('[data-editable], [data-fixture]', 'data-file', (domElement: HTMLElement) =>
    domElement.hasAttribute('data-fixture')
);

registerCustomTools();
setupHtml5VideoSupport();
ContentTools.IMAGE_UPLOADER = imageUploader;

/*
 * Save event
 */
editor.addEventListener<{ regions: Record<string, string> }>('saved', function (ev) {
    editor.busy(true);
    const regions = ev.detail().regions;
    const saves: Promise<unknown>[] = [];

    for (const name of Object.keys(regions)) {
        const regionElement = findRegionElement(name);
        if (!regionElement) {
            continue;
        }
        const component = regionElement.dataset.component;
        if (!component) {
            continue;
        }
        const content = regionElement.hasAttribute('data-fixture')
            ? unwrapFixtureHtml(regions[name], regionElement.tagName)
            : regions[name];

        saves.push(
            Promise.resolve(
                oc.ajax(component, {
                    data: {
                        file: name,
                        content,
                    },
                })
            )
        );
    }

    Promise.all(saves)
        .then(
            () => new ContentTools.FlashUI('ok'),
            () => new ContentTools.FlashUI('no')
        )
        .finally(() => editor.busy(false));
});

/*
 * Region / Fixture focus toolbar switching & active block folder tracking
 */
let defaultTools: string[][] | null = null;
ContentEdit.Root.get().bind('focus', (element) => {
    if (!element || typeof element.closest !== 'function') {
        return;
    }

    if (defaultTools === null) {
        defaultTools = editor.toolbox().tools();
    }

    const region = element.closest((node) => node.type() === 'Region' || node.type() === 'Fixture');
    const regionEl = region ? region.domElement() : null;
    setActiveBlockFolder(regionEl ? regionEl.dataset.folder : null);

    const dataTools = regionEl ? regionEl.dataset.tools : undefined;
    const tools = parseDataTools(dataTools, defaultTools, ContentTools.DEFAULT_TOOLS, element.isFixed());

    if (editor.toolbox().tools() !== tools) {
        editor.toolbox().tools(tools);
    }
});

// Expose globals expected by components/contenteditor/scripts.htm
window.editor = editor;
window.enableEmptyParagraphs = enableEmptyParagraphs;
window.applyEditorTranslations = applyEditorTranslations;
