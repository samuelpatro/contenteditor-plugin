export interface ContentEditorConfig {
    baseUrl?: string;
    csrfToken?: string;
    locale?: string;
    translations?: Record<string, string>;
}

export interface MediaFolderEntry {
    name: string;
    path: string;
}

export interface MediaFileEntry {
    name: string;
    path: string;
    url: string;
}

export interface MediaListResponse {
    folder?: string;
    parent?: string | null;
    folders?: MediaFolderEntry[];
    files?: MediaFileEntry[];
    error?: string;
}

export interface UploadImageResponse {
    url: string;
    filePath: string;
    filename: string;
    size: [number, number];
    errors?: Record<string, string>;
}

export interface RotateImageResponse {
    url: string;
    filePath: string;
    size: [number, number];
    errors?: Record<string, string>;
}

export interface SaveImageResponse {
    url: string;
    filePath: string;
    width: number;
    crop?: string;
    alt: string;
    size: [number, number];
}

export interface ContentToolsEvent<T = Record<string, unknown>> {
    detail(): T;
}

export interface ContentEditNode {
    type(): string;
    domElement(): HTMLElement;
    isFixed(): boolean;
    isMounted(): boolean;
    parent(): ContentEditParent | null;
    closest(predicate: (node: ContentEditNode) => boolean): ContentEditNode | null;
    focus(): void;
    blur(): void;
    taint(): void;
    storeState?(): void;
    restoreState?(): void;
}

export interface ContentEditParent extends ContentEditNode {
    children: ContentEditNode[];
    attach(element: ContentEditNode, index?: number): void;
}

export interface HTMLStringCharacter {
    isTag(tagName: string): boolean;
}

export interface HTMLStringInstance {
    characters: HTMLStringCharacter[];
    length(): number;
    substring(start: number, end?: number): HTMLStringInstance;
    trim(): HTMLStringInstance;
    copy(): HTMLStringInstance;
    optimize(): void;
    html(): string;
    insert(index: number, str: HTMLStringInstance, split?: boolean): HTMLStringInstance;
}

export interface ContentEditTextInstance extends ContentEditNode {
    _domElement: HTMLElement;
    _tagName: string;
    _lastCached?: number;
    _modified?: number;
    _cached?: string;
    content: HTMLStringInstance;
    tagName(): string;
    can(behaviour: string): boolean;
    _syncContent(): void;
    _attributesToString(): string;
    updateInnerHTML(): void;
    blur: (this: ContentEditTextInstance) => void;
    html: (this: ContentEditTextInstance, indent?: string) => string;
    _keyReturn: (this: ContentEditTextInstance, ev: KeyboardEvent) => void;
    constructor: new (tagName: string, attributes: Record<string, string>, content: HTMLStringInstance) => ContentEditTextInstance;
}

export interface ContentToolsToolbox {
    tools(): string[][];
    tools(tools: string[][]): void;
}

export interface ContentToolsEditorApp {
    init(selector: string, namingProp: string, fixtureTest?: (domElement: HTMLElement) => boolean): void;
    syncRegions(selector?: string): void;
    busy(busy: boolean): void;
    toolbox(): ContentToolsToolbox;
    attach(component: unknown): void;
    addEventListener<T = Record<string, unknown>>(eventName: string, callback: (ev: ContentToolsEvent<T>) => void): void;
    createEvent<T = Record<string, unknown>>(eventName: string, detail?: T): ContentToolsEvent<T>;
    dispatchEvent(ev: ContentToolsEvent<unknown>): boolean;
}

export interface ContentToolsImageDialog {
    _domControls?: HTMLElement;
    _domView?: HTMLElement;
    domElement(): HTMLElement | null;
    isMounted(): boolean;
    busy(busy: boolean): void;
    state(state: string): void;
    progress(progress: number): void;
    populate(url: string, size: [number, number]): void;
    clear(): void;
    cropRegion(): number[] | null;
    save(url: string, size: [number, number], attributes?: Record<string, string | number>): void;
    addEventListener<T = Record<string, unknown>>(eventName: string, callback: (ev: ContentToolsEvent<T>) => void): void;
}

export interface ContentToolsVideoDialogInstance {
    _domInput: HTMLInputElement;
    _domButton: HTMLElement;
    _domView: HTMLElement;
    _domPreview: HTMLElement | null;
    _domHtml5Toggle?: HTMLInputElement | null;
    _html5ManuallyToggled?: boolean;
    _videoSize?: [number, number] | null;
    _updatePreviewTimeout?: ReturnType<typeof setTimeout>;
    mount: (this: ContentToolsVideoDialogInstance) => unknown;
    unmount: (this: ContentToolsVideoDialogInstance) => unknown;
    show(): void;
    hide(): void;
    preview: (
        this: ContentToolsVideoDialogInstance,
        url: string,
        options?: { html5?: boolean; mimeType?: string | null }
    ) => HTMLElement | null;
    clearPreview: (this: ContentToolsVideoDialogInstance) => unknown;
    save(): boolean;
    _updateVideoPreview(): void;
    _addDOMEventListeners(): void;
    addEventListener<T = Record<string, unknown>>(eventName: string, callback: (ev: ContentToolsEvent<T>) => void): void;
    createEvent<T = Record<string, unknown>>(eventName: string, detail?: T): ContentToolsEvent<T>;
    dispatchEvent(ev: ContentToolsEvent<unknown>): boolean;
}

export interface ContentToolsToolClass {
    label: string;
    icon: string;
    tagName?: string;
    new (): unknown;
    apply?: (
        this: ContentToolsToolClass,
        element: ContentEditNode,
        selection: unknown,
        callback: (applied: boolean) => void
    ) => void;
    dispatchEditorEvent: (eventName: string, detail: Record<string, unknown>) => boolean;
    _insertAt: (element: ContentEditNode) => [ContentEditNode, number];
}

declare global {
    const ContentTools: {
        EditorApp: { get(): ContentToolsEditorApp };
        RESTRICTED_ATTRIBUTES: Record<string, string[]>;
        DEFAULT_TOOLS: string[][];
        DEFAULT_VIDEO_WIDTH: number;
        DEFAULT_VIDEO_HEIGHT: number;
        IMAGE_UPLOADER: (dialog: ContentToolsImageDialog) => void;
        FlashUI: new (modifier: string) => unknown;
        ModalUI: new () => { show(): void; hide(): void };
        DialogUI: {
            createDiv(classNames: string[]): HTMLDivElement;
            prototype: { _addDOMEventListeners(): void };
        };
        VideoDialog: {
            new (): ContentToolsVideoDialogInstance;
            prototype: ContentToolsVideoDialogInstance;
        };
        Tool: ContentToolsToolClass;
        ToolShelf: { stow(tool: unknown, name: string): void };
        Tools: Record<string, ContentToolsToolClass> & {
            Bold: ContentToolsToolClass;
            Italic: ContentToolsToolClass;
            Heading: ContentToolsToolClass;
            Video: ContentToolsToolClass;
        };
        StylePalette: { add(styles: unknown[]): void };
        Style: new (name: string, cssClass: string, applicableTo?: string[] | null) => unknown;
        getEmbedVideoURL(url: string): string | null;
    };

    const ContentEdit: {
        PREFER_LINE_BREAKS: boolean;
        TRIM_WHITESPACE: boolean;
        LINE_ENDINGS: string;
        INDENT: string;
        LANGUAGE: string;
        _(key: string): string;
        addTranslations(language: string, translations: Record<string, string>): void;
        addCSSClass: (this: void, el: HTMLElement, cls: string) => void;
        removeCSSClass: (this: void, el: HTMLElement, cls: string) => void;
        TagNames: {
            get(): {
                register(cls: unknown, ...tagNames: string[]): void;
            };
        };
        Root: {
            get(): {
                bind(event: string, callback: (element: ContentEditNode) => void): void;
                trigger(event: string, ...args: unknown[]): void;
            };
        };
        Element: {
            prototype: {
                blur: (this: ContentEditNode) => unknown;
                hasCSSClass: (this: ContentEditNode, cls: string) => boolean;
                addCSSClass: (this: ContentEditNode, cls: string) => unknown;
                removeCSSClass: (this: ContentEditNode, cls: string) => unknown;
            };
        };
        Static: new (tagName: string, attributes?: Record<string, string>, content?: string) => ContentEditNode;
        Text: {
            prototype: ContentEditTextInstance;
        };
        Video: new (
            tagName: string,
            attributes: Record<string, string | number>,
            sources?: Array<Record<string, string>>
        ) => ContentEditNode;
    };

    const ContentSelect: {
        Range: {
            new (from: number, to: number): { get(): [number, number]; select(el: HTMLElement): void };
            query(el: HTMLElement): { get(): [number, number]; select(el: HTMLElement): void };
        };
    };

    const HTMLString: {
        String: new (html: string, preserveWhitespace?: boolean) => HTMLStringInstance;
    };

    const oc: {
        ajax(handler: string, options?: { data?: Record<string, unknown> }): unknown;
        useTurbo?: boolean | (() => boolean);
    };

    interface Document {
        documentMode?: number;
    }

    interface Window {
        editor?: ContentToolsEditorApp;
        enableEmptyParagraphs?: () => void;
        applyEditorTranslations?: (locale?: string, translations?: Record<string, string>) => void;
        contentEditorConfig?: ContentEditorConfig;
        __contentEditorPalettesLoaded?: boolean;
    }
}
