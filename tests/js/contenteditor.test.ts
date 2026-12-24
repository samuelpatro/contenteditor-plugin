import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import type { ContentEditNode, ContentToolsEditorApp } from '../../resources/ts/types';
import {
    extractAltFromUrl,
    getActiveBlockFolder,
    getCsrfToken,
    getEndpointUrl,
    getHtml5VideoMimeType,
    isSafeImageUrl,
    isSafeMediaUrl,
    isSvgPath,
    parseDataTools,
    setActiveBlockFolder,
    splitClassNames,
    unwrapFixtureHtml,
} from '../../resources/ts/utils';

const rootDir = join(import.meta.dir, '../..');
const ctSource = readFileSync(join(rootDir, 'assets/content-tools.min.js'), 'utf8');
const ceSource = readFileSync(join(rootDir, 'assets/contenteditor.js'), 'utf8');

describe('utils unit tests', () => {
    test('isSafeMediaUrl validates http(s) and relative paths', () => {
        expect(isSafeMediaUrl('/storage/app/media/clip.mp4')).toBe(true);
        expect(isSafeMediaUrl('https://cdn.example.com/clip.webm?v=1')).toBe(true);
        expect(isSafeMediaUrl('http://example.com/v.mp4')).toBe(true);
        expect(isSafeMediaUrl('javascript:alert(1)')).toBe(false);
        expect(isSafeMediaUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
        expect(isSafeMediaUrl('')).toBe(false);
        expect(isSafeMediaUrl(null)).toBe(false);
    });

    test('isSafeImageUrl rejects unsafe characters and schemes', () => {
        expect(isSafeImageUrl('https://example.com/pic.png')).toBe(true);
        expect(isSafeImageUrl('/storage/app/media/pic.webp')).toBe(true);
        expect(isSafeImageUrl('javascript:alert(1)')).toBe(false);
        expect(isSafeImageUrl('https://example.com/a"b.png')).toBe(false);
        expect(isSafeImageUrl('https://example.com/a b.png')).toBe(false);
        expect(isSafeImageUrl('https://example.com/<tag>.png')).toBe(false);
    });

    test('getHtml5VideoMimeType detects supported extensions', () => {
        expect(getHtml5VideoMimeType('/a/b/clip.mp4?t=1#frag')).toBe('video/mp4');
        expect(getHtml5VideoMimeType('/clip.m4v')).toBe('video/mp4');
        expect(getHtml5VideoMimeType('https://x.test/v.WEBM')).toBe('video/webm');
        expect(getHtml5VideoMimeType('/v.ogv')).toBe('video/ogg');
        expect(getHtml5VideoMimeType('/v.ogg')).toBe('video/ogg');
        expect(getHtml5VideoMimeType('https://youtube.com/watch?v=abc')).toBeNull();
    });

    test('extractAltFromUrl decodes filename cleanly', () => {
        expect(extractAltFromUrl('https://example.com/path/my%20photo.png?w=100#top')).toBe('my photo.png');
        expect(extractAltFromUrl('/img/hero.jpg')).toBe('hero.jpg');
        expect(extractAltFromUrl('https://example.com/%E0%A4%A.png')).toBe('%E0%A4%A.png');
    });

    test('unwrapFixtureHtml strips ContentTools 1.5+ outer fixture wrapper', () => {
        expect(
            unwrapFixtureHtml(
                '<h3 data-fixture="" data-ce-tag="p" data-file="title.htm" class="hero">Hello <strong>world</strong></h3>',
                'H3'
            )
        ).toBe('Hello <strong>world</strong>');

        expect(unwrapFixtureHtml('Plain text without wrapper', 'H3')).toBe('Plain text without wrapper');
        expect(unwrapFixtureHtml('<p>Inner paragraph</p>', 'DIV')).toBe('<p>Inner paragraph</p>');
        expect(unwrapFixtureHtml('', 'H2')).toBe('');
    });

    test('parseDataTools resolves empty, wildcard, custom, and fixed toolbars', () => {
        const defaults = [['bold', 'italic'], ['undo', 'redo', 'remove']];
        const all = [['bold', 'italic', 'heading']];

        expect(parseDataTools('', defaults, all, false)).toEqual(defaults);
        expect(parseDataTools(undefined, defaults, all, false)).toEqual(defaults);
        expect(parseDataTools('*', defaults, all, false)).toEqual(all);
        expect(parseDataTools('*', defaults, all, true)).toEqual([['undo', 'redo', 'remove']]);
        expect(parseDataTools(' bold , italic , ', defaults, all, true)).toEqual([['bold', 'italic']]);
    });

    test('getEndpointUrl and getCsrfToken respect window.contentEditorConfig', () => {
        const g = globalThis as unknown as Record<string, unknown>;
        const prevWindow = g.window;
        const prevDocument = g.document;
        try {
            g.document = {
                location: { origin: 'https://fallback.test' },
                querySelector: () => ({ getAttribute: () => 'meta-token' }),
            };
            g.window = {
                contentEditorConfig: {
                    baseUrl: 'https://site.test/cms/contenteditor/',
                    csrfToken: 'config-token',
                },
            };
            expect(getEndpointUrl('/image/upload')).toBe('https://site.test/cms/contenteditor/image/upload');
            expect(getEndpointUrl('media/list')).toBe('https://site.test/cms/contenteditor/media/list');
            expect(getCsrfToken()).toBe('config-token');

            g.window = {};
            expect(getEndpointUrl('/image/save')).toBe('https://fallback.test/contenteditor/image/save');
            expect(getCsrfToken()).toBe('meta-token');
        } finally {
            g.window = prevWindow;
            g.document = prevDocument;
        }
    });

    test('splitClassNames, isSvgPath, and active block folder helpers work cleanly', () => {
        expect(splitClassNames('  btn   btn-primary  mt-2 ')).toEqual(['btn', 'btn-primary', 'mt-2']);
        expect(splitClassNames('')).toEqual([]);
        expect(isSvgPath('/media/icon.SVG?v=1#hash')).toBe(true);
        expect(isSvgPath('/media/photo.png')).toBe(false);

        setActiveBlockFolder(' /hero ');
        expect(getActiveBlockFolder()).toBe('/hero');
        setActiveBlockFolder('   ');
        expect(getActiveBlockFolder()).toBeNull();
    });
});

// Minimal DOM implementation sufficient to run ContentTools v1.6.16 + bundled contenteditor.js
class FakeElement {
    tagName: string;
    nodeName: string;
    nodeType = 1;
    ownerDocument: unknown;
    _attrMap = new Map<string, string>();
    children: Array<FakeElement | FakeTextNode> = [];
    childNodes: Array<FakeElement | FakeTextNode>;
    parentNode: FakeElement | null = null;
    listeners = new Map<string, Array<(ev: unknown) => void>>();
    style: Record<string, string> = {};
    value = '';
    checked = false;
    _textContent = '';
    _innerHTML = '';
    complete = false;
    naturalWidth = 0;
    naturalHeight = 0;
    _href = '';
    hostname = '';
    pathname = '';
    search = '';
    dataset: Record<string, string | undefined>;

    constructor(tagName: string, ownerDocument: unknown) {
        this.tagName = tagName.toUpperCase();
        this.nodeName = this.tagName;
        this.ownerDocument = ownerDocument;
        this.childNodes = this.children;
        this.dataset = new Proxy(
            {},
            {
                get: (_, prop) => {
                    const attr = 'data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
                    return this._attrMap.has(attr) ? this._attrMap.get(attr) : undefined;
                },
                set: (_, prop, val) => {
                    const attr = 'data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
                    this._attrMap.set(attr, String(val));
                    return true;
                },
            }
        );
    }
    get firstChild() {
        return this.children[0] || null;
    }
    get firstElementChild(): FakeElement | null {
        return this.children.find((c) => c instanceof FakeElement) || null;
    }
    get href() {
        return this._href;
    }
    set href(v: string) {
        this._href = String(v);
        try {
            const u = new URL(this._href, 'http://example.test');
            this.hostname = u.hostname;
            this.pathname = u.pathname;
            this.search = u.search;
        } catch {
            this.hostname = '';
            this.pathname = '';
            this.search = '';
        }
    }
    get attributes(): Array<{ name: string; value: string }> {
        return Array.from(this._attrMap.entries()).map(([name, value]) => ({ name, value }));
    }
    hasAttributes(): boolean {
        return this._attrMap.size > 0;
    }
    get className() {
        return this._attrMap.get('class') || '';
    }
    set className(v: string) {
        this._attrMap.set('class', String(v));
    }
    get textContent() {
        if (this.children.length) return this.children.map((c) => c.textContent).join('');
        return this._textContent;
    }
    set textContent(v: string) {
        this.children.length = 0;
        this._textContent = String(v);
    }
    get innerHTML() {
        return this._innerHTML;
    }
    set innerHTML(v: string) {
        this._innerHTML = String(v);
    }
    setAttribute(k: string, v: string) {
        this._attrMap.set(k, String(v));
    }
    getAttribute(k: string) {
        return this._attrMap.has(k) ? this._attrMap.get(k)! : null;
    }
    hasAttribute(k: string) {
        return this._attrMap.has(k);
    }
    removeAttribute(k: string) {
        this._attrMap.delete(k);
    }
    appendChild<T extends FakeElement | FakeTextNode>(child: T): T {
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = this;
        this.children.push(child);
        return child;
    }
    insertBefore<T extends FakeElement | FakeTextNode>(child: T, ref: FakeElement | FakeTextNode | null): T {
        if (child.parentNode) child.parentNode.removeChild(child);
        const idx = ref ? this.children.indexOf(ref) : -1;
        child.parentNode = this;
        if (idx === -1) this.children.push(child);
        else this.children.splice(idx, 0, child);
        return child;
    }
    removeChild<T extends FakeElement | FakeTextNode>(child: T): T {
        const idx = this.children.indexOf(child);
        if (idx !== -1) this.children.splice(idx, 1);
        child.parentNode = null;
        return child;
    }
    replaceChild<T extends FakeElement | FakeTextNode>(newChild: FakeElement | FakeTextNode, oldChild: T): T {
        if (newChild.parentNode) newChild.parentNode.removeChild(newChild);
        const idx = this.children.indexOf(oldChild);
        newChild.parentNode = this;
        if (idx !== -1) this.children.splice(idx, 1, newChild);
        else this.children.push(newChild);
        oldChild.parentNode = null;
        return oldChild;
    }
    addEventListener(type: string, fn: (ev: unknown) => void) {
        if (!this.listeners.has(type)) this.listeners.set(type, []);
        this.listeners.get(type)!.push(fn);
    }
    removeEventListener(type: string, fn: (ev: unknown) => void) {
        const list = this.listeners.get(type);
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx !== -1) list.splice(idx, 1);
    }
    dispatchEvent(ev: Record<string, unknown>) {
        ev.target = ev.target || this;
        ev.preventDefault = ev.preventDefault || (() => { ev.defaultPrevented = true; });
        ev.stopPropagation = ev.stopPropagation || (() => {});
        for (const fn of [...(this.listeners.get(String(ev.type)) || [])]) {
            fn.call(this, ev);
        }
        return !ev.defaultPrevented;
    }
    click() {
        this.dispatchEvent({ type: 'click' });
    }
    blur() {}
    focus() {}
    matches(selector: string): boolean {
        if (selector.includes(',')) {
            return selector.split(',').some((s) => this.matches(s.trim()));
        }
        if (selector.startsWith('.')) {
            const cls = (this.getAttribute('class') || '').split(/\s+/);
            return cls.includes(selector.slice(1));
        }
        if (selector.startsWith('[') && selector.endsWith(']')) {
            const inner = selector.slice(1, -1);
            if (inner.includes('=')) {
                const [k, raw] = inner.split('=');
                const v = raw.replace(/^["']|["']$/g, '');
                return this.getAttribute(k) === v;
            }
            return this.hasAttribute(inner);
        }
        return this.tagName === selector.toUpperCase();
    }
    querySelectorAll(selector: string): FakeElement[] {
        const res: FakeElement[] = [];
        const walk = (node: FakeElement) => {
            for (const c of node.children) {
                if (c instanceof FakeElement) {
                    if (c.matches(selector)) res.push(c);
                    walk(c);
                }
            }
        };
        walk(this);
        return res;
    }
    querySelector(selector: string): FakeElement | null {
        return this.querySelectorAll(selector)[0] || null;
    }
    getBoundingClientRect() {
        return { top: 0, left: 0, width: 100, height: 40, right: 100, bottom: 40 };
    }
    contains(el: FakeElement | null) {
        let cur: FakeElement | null = el;
        while (cur) {
            if (cur === this) return true;
            cur = cur.parentNode;
        }
        return false;
    }
}

class FakeTextNode {
    nodeType = 3;
    textContent: string;
    parentNode: FakeElement | null = null;
    constructor(text: string) {
        this.textContent = String(text);
    }
}

class FakeFormData {
    entries: Array<[string, unknown]> = [];
    append(k: string, v: unknown) {
        this.entries.push([k, v]);
    }
    get(k: string) {
        const f = this.entries.find(([key]) => key === k);
        return f ? f[1] : null;
    }
}

function createEditorSandbox(ajaxResult: () => unknown = () => undefined) {
    const ajaxCalls: Array<{ comp: string; opts: { data: { file: string; content: string } } }> = [];
    const xhrLog: Array<{ method: string; url: string; headers: Record<string, string>; body: FakeFormData | undefined }> = [];
    let nextXhrHandler: ((req: FakeXHR) => { status: number; body: unknown }) | null = null;
    let imageProbeHandler: ((img: FakeImage, src: string) => void) | null = null;

    class FakeXHR {
        readyState = 0;
        status = 0;
        responseText = '';
        method = '';
        url = '';
        headers: Record<string, string> = {};
        body: FakeFormData | undefined;
        listeners = new Map<string, Array<(ev: unknown) => void>>();
        upload = { addEventListener: () => {}, removeEventListener: () => {} };

        addEventListener(type: string, fn: (ev: unknown) => void) {
            if (!this.listeners.has(type)) this.listeners.set(type, []);
            this.listeners.get(type)!.push(fn);
        }
        removeEventListener(type: string, fn: (ev: unknown) => void) {
            const l = this.listeners.get(type);
            if (l) {
                const i = l.indexOf(fn);
                if (i !== -1) l.splice(i, 1);
            }
        }
        open(method: string, url: string) {
            this.method = method;
            this.url = url;
        }
        setRequestHeader(k: string, v: string) {
            this.headers[k] = v;
        }
        send(body?: FakeFormData) {
            this.body = body;
            xhrLog.push({ method: this.method, url: this.url, headers: { ...this.headers }, body });
            if (nextXhrHandler) {
                const resp = nextXhrHandler(this);
                this.readyState = 4;
                this.status = resp.status;
                this.responseText = typeof resp.body === 'string' ? resp.body : JSON.stringify(resp.body);
                for (const fn of this.listeners.get('readystatechange') || []) {
                    fn({ target: this });
                }
            }
        }
        abort() {}
    }

    class FakeImage {
        _src = '';
        naturalWidth = 0;
        naturalHeight = 0;
        onload?: () => void;
        onerror?: () => void;
        set src(val: string) {
            this._src = val;
            if (imageProbeHandler) {
                imageProbeHandler(this, val);
            }
        }
        get src() {
            return this._src;
        }
    }

    const fakeDoc: Record<string, unknown> = {
        location: { origin: 'https://example.test' },
        documentElement: null,
        body: null,
        head: null,
        createElement(tag: string) {
            return new FakeElement(tag, fakeDoc);
        },
        createTextNode(t: string) {
            return new FakeTextNode(t);
        },
        addEventListener() {},
        removeEventListener() {},
        querySelectorAll(sel: string) {
            return (fakeDoc.body as FakeElement).querySelectorAll(sel);
        },
        querySelector(sel: string) {
            return (fakeDoc.body as FakeElement).querySelector(sel);
        },
        activeElement: null,
    };
    const htmlEl = new FakeElement('html', fakeDoc);
    const headEl = new FakeElement('head', fakeDoc);
    const bodyEl = new FakeElement('body', fakeDoc);
    htmlEl.appendChild(headEl);
    htmlEl.appendChild(bodyEl);
    fakeDoc.documentElement = htmlEl;
    fakeDoc.head = headEl;
    fakeDoc.body = bodyEl;

    const reg1 = new FakeElement('div', fakeDoc);
    reg1.setAttribute('data-editable', '');
    reg1.setAttribute('data-file', 'sk/hero/body.htm');
    reg1.setAttribute('data-component', 'contenteditor::onSave');
    reg1.setAttribute('data-tools', '');
    bodyEl.appendChild(reg1);

    const reg2 = new FakeElement('h2', fakeDoc);
    reg2.setAttribute('data-fixture', '');
    reg2.setAttribute('data-file', 'title.htm');
    reg2.setAttribute('data-component', 'ce2::onSave');
    reg2.setAttribute('data-tools', 'bold, italic');
    bodyEl.appendChild(reg2);

    const sandbox: Record<string, unknown> = {
        window: null,
        document: fakeDoc,
        navigator: { userAgent: 'Mozilla/5.0' },
        location: fakeDoc.location,
        FormData: FakeFormData,
        XMLHttpRequest: FakeXHR,
        Image: FakeImage,
        HTMLElement: FakeElement,
        Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
        contentEditorConfig: {
            baseUrl: 'https://example.test/cms/contenteditor',
            csrfToken: 'test-csrf-token-123',
        },
        oc: {
            ajax(comp: string, opts: { data: { file: string; content: string } }) {
                ajaxCalls.push({ comp, opts });
                return ajaxResult();
            },
            useTurbo() {
                return false;
            },
        },
        setTimeout: () => 0,
        clearTimeout: () => {},
        console,
        Date,
        parseInt,
        encodeURIComponent,
        decodeURIComponent,
        addEventListener: () => {},
        removeEventListener: () => {},
        getComputedStyle: () => ({ getPropertyValue: () => '' }),
        getSelection: () => ({ rangeCount: 0, removeAllRanges: () => {}, addRange: () => {} }),
    };
    sandbox.window = sandbox;
    sandbox.self = sandbox;

    const ctx = vm.createContext(sandbox);
    vm.runInContext(ctSource, ctx, { filename: 'content-tools.min.js' });
    vm.runInContext(ceSource, ctx, { filename: 'contenteditor.js' });

    return {
        sandbox,
        reg1,
        reg2,
        ajaxCalls,
        xhrLog,
        setXhrHandler: (fn: (req: FakeXHR) => { status: number; body: unknown }) => {
            nextXhrHandler = fn;
        },
        setImageProbeHandler: (fn: (img: FakeImage, src: string) => void) => {
            imageProbeHandler = fn;
        },
    };
}

describe('ContentTools v1.6.16 + bundled contenteditor.js integration', () => {
    test('registers WCAG tags, custom heading/small tools, and syncRegions', () => {
        const { sandbox } = createEditorSandbox();
        const CT = sandbox.ContentTools as typeof ContentTools;
        const ed = sandbox.editor as typeof window.editor;

        expect(CT.Tools.Bold.tagName).toBe('strong');
        expect(CT.Tools.Italic.tagName).toBe('em');
        expect(CT.Tools.Subheading3.tagName).toBe('h3');
        expect(CT.Tools.Subheading4.tagName).toBe('h4');
        expect(CT.Tools.Subheading5.tagName).toBe('h5');
        expect(CT.Tools.Small.tagName).toBe('small');
        expect(typeof ed?.syncRegions).toBe('function');
    });

    test('multi-region save unwraps ContentTools 1.6.16 fixture outer HTML and switches toolbars', () => {
        const { sandbox, reg1, reg2, ajaxCalls } = createEditorSandbox();
        const CE = sandbox.ContentEdit as typeof ContentEdit;
        const ed = sandbox.editor as ContentToolsEditorApp;

        ed.toolbox().tools([['bold', 'italic', 'link'], ['undo', 'redo', 'remove']]);

        // Simulate ContentTools 1.6.16 saved event where fixtures emit outer HTML
        ed.dispatchEvent(
            ed.createEvent('saved', {
                regions: {
                    'sk/hero/body.htm': '<p>Updated body</p>',
                    'title.htm':
                        '<h2 data-fixture="" data-ce-tag="p" data-file="title.htm">New <strong>Title</strong></h2>',
                    'nonexistent.htm': 'Ignored',
                },
            })
        );

        expect(ajaxCalls).toHaveLength(2);
        expect(ajaxCalls[0]).toEqual({
            comp: 'contenteditor::onSave',
            opts: { data: { file: 'sk/hero/body.htm', content: '<p>Updated body</p>' } },
        });
        expect(ajaxCalls[1]).toEqual({
            comp: 'ce2::onSave',
            opts: { data: { file: 'title.htm', content: 'New <strong>Title</strong>' } },
        });

        // Focus switching & default tools restoration
        const makeMockElem = (domEl: FakeElement, fixed: boolean) => ({
            closest(pred: (n: { type(): string; domElement(): FakeElement }) => boolean) {
                const node = { type: () => (fixed ? 'Fixture' : 'Region'), domElement: () => domEl };
                return pred(node) ? node : null;
            },
            isFixed: () => fixed,
        });

        CE.Root.get().trigger('focus', makeMockElem(reg2, true));
        expect(ed.toolbox().tools()).toEqual([['bold', 'italic']]);

        CE.Root.get().trigger('focus', makeMockElem(reg1, false));
        expect(ed.toolbox().tools()).toEqual([['bold', 'italic', 'link'], ['undo', 'redo', 'remove']]);
    });

    test('save flashes ok only after every region saved, and no when one fails', async () => {
        const cases: Array<[() => unknown, string]> = [
            [() => Promise.resolve({}), 'ok'],
            [() => Promise.reject(new Error('Access Denied')), 'no'],
        ];
        for (const [ajaxResult, expected] of cases) {
            const { sandbox } = createEditorSandbox(ajaxResult);
            const flashes: string[] = [];
            (sandbox.ContentTools as { FlashUI: unknown }).FlashUI = function (modifier: string) {
                flashes.push(modifier);
            };
            const ed = sandbox.editor as ContentToolsEditorApp;

            ed.dispatchEvent(
                ed.createEvent('saved', {
                    regions: { 'sk/hero/body.htm': '<p>Updated body</p>', 'title.htm': '<h2>Title</h2>' },
                })
            );
            expect(flashes).toEqual([]);
            await new Promise((resolve) => setTimeout(resolve, 0));
            expect(flashes).toEqual([expected]);
        }
    });

    test('allow empty paragraphs keeps empty <p> attached and serializes <br>', () => {
        const { sandbox } = createEditorSandbox();
        const CE = sandbox.ContentEdit as typeof ContentEdit;
        const enableEmpty = sandbox.enableEmptyParagraphs as () => void;
        enableEmpty();

        const mockRegion: { type(): string; children: unknown[]; attach(el: Record<string, unknown>, i: number): void } = {
            type: () => 'Region',
            children: [],
            attach(el, i) {
                this.children.splice(i, 0, el);
                el._parent = this;
            },
        };
        const p1 = new (CE.Text as unknown as new (tag: string, attrs: object, content: string) => Record<string, unknown>)('p', {}, 'Hello');
        const pEmpty = new (CE.Text as unknown as new (tag: string, attrs: object, content: string) => Record<string, unknown>)('p', {}, '');
        mockRegion.attach(p1, 0);
        mockRegion.attach(pEmpty, 1);

        (pEmpty.blur as () => void)();
        expect(mockRegion.children).toHaveLength(2);
        expect((pEmpty.html as () => string)()).toContain('<br>');

        const soloRegion = { type: () => 'Region', children: [] as unknown[] };
        const soloEmpty = new (CE.Text as unknown as new (tag: string, attrs: object, content: string) => Record<string, unknown>)('p', {}, '');
        soloRegion.children.push(soloEmpty);
        soloEmpty._parent = soloRegion;
        expect((soloEmpty.html as () => string)()).not.toContain('<br>');
    });

    test('HTML5 video dialog auto-detects mp4, renders <video>, and rejects unsafe URLs', () => {
        const { sandbox } = createEditorSandbox();
        const CT = sandbox.ContentTools as typeof ContentTools;
        const ed = sandbox.editor as ContentToolsEditorApp;

        const vDialog = new CT.VideoDialog();
        ed.attach(vDialog);
        vDialog.mount();
        expect(vDialog._domHtml5Toggle).toBeTruthy();

        let savedDetail: Record<string, unknown> = {};
        vDialog.addEventListener('save', (ev) => {
            savedDetail = ev.detail();
        });

        vDialog._domInput.value = '/storage/app/media/demo.mp4';
        vDialog._updateVideoPreview();
        expect(vDialog._domHtml5Toggle?.checked).toBe(true);
        expect(vDialog._domPreview?.tagName).toBe('VIDEO');

        vDialog.save();
        expect(savedDetail.html5).toBe(true);
        expect(savedDetail.mimeType).toBe('video/mp4');

        vDialog._domInput.value = 'javascript:alert(1)';
        vDialog.save();
        expect(savedDetail.url).toBe('');
        vDialog.unmount();
    });

    test('ImageDialog combines URL insertion, Media Library, subdirectory baseUrl, and CSRF headers', () => {
        const { sandbox, xhrLog, setXhrHandler, setImageProbeHandler } = createEditorSandbox();
        const CT = sandbox.ContentTools as typeof ContentTools;
        const ed = sandbox.editor as ContentToolsEditorApp;

        const imgDialog = new (CT as unknown as { ImageDialog: new () => Record<string, unknown> }).ImageDialog();
        ed.attach(imgDialog);
        (imgDialog.mount as () => void)();

        const controls = imgDialog._domControls as FakeElement;
        const view = imgDialog._domView as FakeElement;
        const domEl = (imgDialog.domElement as () => FakeElement)();
        const leftGroup = controls.querySelector('.ct-control-group--left')!;
        const mediaBtn = leftGroup.querySelector('.ct-control--media')!;
        const urlInput = leftGroup.querySelector('.ct-image-dialog__url-input')!;
        const urlBtn = leftGroup.querySelector('.ct-control--url')!;

        expect(mediaBtn).toBeTruthy();
        expect(urlInput).toBeTruthy();
        expect(urlBtn).toBeTruthy();

        let imgSavedArgs: Record<string, unknown> = {};
        (imgDialog.addEventListener as (ev: string, fn: (e: { detail(): Record<string, unknown> }) => void) => void)(
            'save',
            (ev) => {
                imgSavedArgs = ev.detail();
            }
        );

        // 1. External URL insert: zero backend XHR
        setImageProbeHandler((img) => {
            img.naturalWidth = 800;
            img.naturalHeight = 600;
            img.onload?.();
        });
        urlInput.value = 'https://cdn.example.com/banner.jpg';
        urlInput.dispatchEvent({ type: 'input' });
        urlBtn.click();

        expect(domEl.getAttribute('class')).toContain('ct-image-dialog--external');
        (imgDialog.dispatchEvent as (ev: unknown) => void)(
            (imgDialog.createEvent as (n: string) => unknown)('imageuploader.save')
        );
        expect(xhrLog).toHaveLength(0);
        expect(imgSavedArgs.imageURL).toBe('https://cdn.example.com/banner.jpg');
        expect(imgSavedArgs.imageSize).toEqual([800, 600]);

        // 2. Clear & open Media Library under subdirectory baseUrl
        (imgDialog.dispatchEvent as (ev: unknown) => void)(
            (imgDialog.createEvent as (n: string) => unknown)('imageuploader.clear')
        );
        expect(domEl.getAttribute('class') || '').not.toContain('ct-image-dialog--external');

        setXhrHandler((req) => {
            if (req.url === 'https://example.test/cms/contenteditor/media/list') {
                return { status: 200, body: { folder: '/', parent: null, folders: [{ name: 'blog', path: '/blog' }], files: [] } };
            }
            if (req.url === 'https://example.test/cms/contenteditor/media/list?folder=%2Fblog') {
                return {
                    status: 200,
                    body: {
                        folder: '/blog',
                        parent: '/',
                        folders: [],
                        files: [{ name: 'hero.jpg', path: '/blog/hero.jpg', url: 'https://example.test/cms/storage/app/media/blog/hero.jpg' }],
                    },
                };
            }
            if (req.url === 'https://example.test/cms/contenteditor/image/upload') {
                return {
                    status: 200,
                    body: { url: 'https://example.test/cms/storage/app/media/blog/new.png', filePath: '/blog/new.png', filename: 'new.png', size: [400, 300] },
                };
            }
            if (req.url === 'https://example.test/cms/contenteditor/image/save') {
                return { status: 200, body: { filePath: '/storage/app/media/blog/hero.jpg', size: [1200, 800], alt: 'hero.jpg' } };
            }
            return { status: 404, body: {} };
        });

        mediaBtn.click();
        expect(domEl.getAttribute('class')).toContain('ct-image-dialog--media');
        view.querySelector('.ct-media-browser__item--folder')!.click();

        // 3. Upload while /blog is open -> sends folder=/blog + X-CSRF-TOKEN to subdirectory URL
        xhrLog.length = 0;
        (imgDialog.dispatchEvent as (ev: unknown) => void)(
            (imgDialog.createEvent as (n: string, d: unknown) => unknown)('imageuploader.fileready', { file: { name: 'new.png' } })
        );
        expect(xhrLog).toHaveLength(1);
        expect(xhrLog[0].url).toBe('https://example.test/cms/contenteditor/image/upload');
        expect(xhrLog[0].headers['X-CSRF-TOKEN']).toBe('test-csrf-token-123');
        expect(xhrLog[0].body?.get('folder')).toBe('/blog');

        // 4. Select Media Library image -> resets external state & sends X-CSRF-TOKEN on /image/save
        (imgDialog.dispatchEvent as (ev: unknown) => void)(
            (imgDialog.createEvent as (n: string) => unknown)('imageuploader.clear')
        );
        mediaBtn.click();
        setImageProbeHandler((img) => {
            img.naturalWidth = 1200;
            img.naturalHeight = 800;
            img.onload?.();
        });
        view.querySelector('.ct-media-browser__item--image')!.click();
        expect(domEl.getAttribute('class') || '').not.toContain('ct-image-dialog--media');
        expect(domEl.getAttribute('class') || '').not.toContain('ct-image-dialog--external');

        xhrLog.length = 0;
        (imgDialog.dispatchEvent as (ev: unknown) => void)(
            (imgDialog.createEvent as (n: string) => unknown)('imageuploader.save')
        );
        expect(xhrLog).toHaveLength(1);
        expect(xhrLog[0].url).toBe('https://example.test/cms/contenteditor/image/save');
        expect(xhrLog[0].headers['X-CSRF-TOKEN']).toBe('test-csrf-token-123');
        expect(xhrLog[0].body?.get('filePath')).toBe('/blog/hero.jpg');
        expect(imgSavedArgs.imageURL).toBe('/storage/app/media/blog/hero.jpg');

        // 5. Loading URL while Media Library is open closes Media Library
        (imgDialog.dispatchEvent as (ev: unknown) => void)(
            (imgDialog.createEvent as (n: string) => unknown)('imageuploader.clear')
        );
        mediaBtn.click();
        urlInput.value = 'https://cdn.example.com/other.png';
        urlInput.dispatchEvent({ type: 'input' });
        urlBtn.click();
        expect(domEl.getAttribute('class') || '').not.toContain('ct-image-dialog--media');
        expect(domEl.getAttribute('class')).toContain('ct-image-dialog--external');

        (imgDialog.unmount as () => void)();
    });

    test('ContentTools 1.6.16 Fixture.html() output unwraps cleanly to inner HTML', () => {
        const { sandbox, reg2 } = createEditorSandbox();
        const CE = sandbox.ContentEdit as {
            Fixture: new (el: FakeElement) => { html(): string; children: Array<{ content: unknown }> };
        };
        reg2.innerHTML = 'Hello <strong>world</strong>';
        reg2.textContent = 'Hello world';
        const fixture = new CE.Fixture(reg2);
        const rawHtml = fixture.html();
        expect(rawHtml).toContain('<h2');
        expect(unwrapFixtureHtml(rawHtml, reg2.tagName)).not.toContain('<h2');
    });

    test('ImageDialog handles invalid URL and Media Library errors gracefully', () => {
        const { sandbox, xhrLog, setXhrHandler } = createEditorSandbox();
        const CT = sandbox.ContentTools as typeof ContentTools;
        const ed = sandbox.editor as ContentToolsEditorApp;

        const imgDialog = new (CT as unknown as { ImageDialog: new () => Record<string, unknown> }).ImageDialog();
        ed.attach(imgDialog);
        (imgDialog.mount as () => void)();

        const controls = imgDialog._domControls as FakeElement;
        const domEl = (imgDialog.domElement as () => FakeElement)();
        const leftGroup = controls.querySelector('.ct-control-group--left')!;
        const mediaBtn = leftGroup.querySelector('.ct-control--media')!;
        const urlInput = leftGroup.querySelector('.ct-image-dialog__url-input')!;
        const urlBtn = leftGroup.querySelector('.ct-control--url')!;

        // Unsafe URL triggers error without marking external
        urlInput.value = 'javascript:alert(1)';
        urlInput.dispatchEvent({ type: 'input' });
        urlBtn.click();
        expect(domEl.getAttribute('class') || '').not.toContain('ct-image-dialog--external');

        // 400 error from Media Library does not open browser
        setXhrHandler(() => ({ status: 400, body: { error: 'Invalid path' } }));
        mediaBtn.click();
        expect(xhrLog).toHaveLength(1);
        expect(domEl.getAttribute('class') || '').not.toContain('ct-image-dialog--media');

        (imgDialog.unmount as () => void)();
    });

    test('frontend translations, multi-class Style Palettes, and hr tool work cleanly', () => {
        const { sandbox } = createEditorSandbox();
        const CE = sandbox.ContentEdit as typeof ContentEdit;
        const CT = sandbox.ContentTools as typeof ContentTools;

        // Frontend i18n (#86)
        const applyI18n = sandbox.applyEditorTranslations as (
            locale: string,
            translations: Record<string, string>
        ) => void;
        applyI18n('sk', { 'Media Library': 'Knižnica médií', Bold: 'Tučné' });
        expect(CE._('Media Library')).toBe('Knižnica médií');
        expect(CE._('Bold')).toBe('Tučné');

        // Multi-class Style Palette (#62)
        const p = new (CE.Text as unknown as new (tag: string, attrs: object, content: string) => Record<string, unknown>)(
            'p',
            {},
            'Button text'
        );
        (p.addCSSClass as (c: string) => void)('btn btn-primary');
        expect((p.hasCSSClass as (c: string) => boolean)('btn btn-primary')).toBe(true);
        expect((p.hasCSSClass as (c: string) => boolean)('btn')).toBe(true);
        expect((p.hasCSSClass as (c: string) => boolean)('btn-primary')).toBe(true);
        (p.removeCSSClass as (c: string) => void)('btn btn-primary');
        expect((p.hasCSSClass as (c: string) => boolean)('btn btn-primary')).toBe(false);

        // Horizontal rule tool (#24)
        expect(CT.Tools.HorizontalRule).toBeTruthy();
        const mockRegion: { type(): string; children: Array<{ html(): string }>; attach(el: { html(): string }, i?: number): void } = {
            type: () => 'Region',
            children: [],
            attach(el, i) {
                this.children.splice(i ?? this.children.length, 0, el);
            },
        };
        const pNode = {
            type: () => 'Text',
            isFixed: () => false,
            parent: () => mockRegion,
        };
        mockRegion.children.push({ html: () => '<p>hi</p>' });
        let applied = false;
        CT.Tools.HorizontalRule._insertAt = () => [pNode as unknown as ContentEditNode, 1];
        CT.Tools.HorizontalRule.apply?.call(
            CT.Tools.HorizontalRule,
            pNode as unknown as Parameters<NonNullable<typeof CT.Tools.HorizontalRule.apply>>[0],
            null,
            (ok) => {
                applied = ok;
            }
        );
        expect(applied).toBe(true);
        expect(mockRegion.children).toHaveLength(2);
        expect(mockRegion.children[1].html()).toBe('<hr>');
    });

    test('per-block data-folder, image rotation, and SVG vector mode work in ImageDialog', () => {
        const { sandbox, reg1, xhrLog, setXhrHandler, setImageProbeHandler } = createEditorSandbox();
        const CT = sandbox.ContentTools as typeof ContentTools;
        const CE = sandbox.ContentEdit as typeof ContentEdit;
        const ed = sandbox.editor as ContentToolsEditorApp;

        // Focus a region with data-folder="/hero" (#14)
        reg1.setAttribute('data-folder', '/hero');
        CE.Root.get().trigger('focus', {
            closest(pred: (n: { type(): string; domElement(): FakeElement }) => boolean) {
                const node = { type: () => 'Region', domElement: () => reg1 };
                return pred(node) ? node : null;
            },
            isFixed: () => false,
        });

        const imgDialog = new (CT as unknown as { ImageDialog: new () => Record<string, unknown> }).ImageDialog();
        ed.attach(imgDialog);
        (imgDialog.mount as () => void)();

        const domEl = (imgDialog.domElement as () => FakeElement)();
        const controls = imgDialog._domControls as FakeElement;
        const mediaBtn = controls.querySelector('.ct-control--media')!;

        setXhrHandler((req) => {
            if (req.url.includes('/media/list?folder=%2Fhero')) {
                return { status: 200, body: { folder: '/hero', parent: '/', folders: [], files: [] } };
            }
            if (req.url.endsWith('/image/upload')) {
                const isSvg = (req.body?.get('image') as { name?: string } | null)?.name?.endsWith('.svg');
                return {
                    status: 200,
                    body: isSvg
                        ? { url: 'https://example.test/cms/storage/app/media/hero/logo.svg', filePath: '/hero/logo.svg', filename: 'logo.svg', size: [200, 100] }
                        : { url: 'https://example.test/cms/storage/app/media/hero/pic.png', filePath: '/hero/pic.png', filename: 'pic.png', size: [400, 200] },
                };
            }
            if (req.url.endsWith('/image/rotate')) {
                return {
                    status: 200,
                    body: { url: 'https://example.test/cms/storage/app/media/hero/pic-r.png', filePath: '/hero/pic-r.png', size: [200, 400] },
                };
            }
            return { status: 404, body: {} };
        });

        // Opening Media Library defaults to active block's /hero folder
        xhrLog.length = 0;
        mediaBtn.click();
        expect(xhrLog[0].url).toBe('https://example.test/cms/contenteditor/media/list?folder=%2Fhero');

        // Direct upload sends /hero folder + X-CSRF-TOKEN
        xhrLog.length = 0;
        (imgDialog.dispatchEvent as (ev: unknown) => void)(
            (imgDialog.createEvent as (n: string, d: unknown) => unknown)('imageuploader.fileready', { file: { name: 'pic.png' } })
        );
        expect(xhrLog[0].body?.get('folder')).toBe('/hero');

        // Rotate CW calls POST /image/rotate with X-CSRF-TOKEN and updates image
        xhrLog.length = 0;
        (imgDialog.dispatchEvent as (ev: unknown) => void)(
            (imgDialog.createEvent as (n: string) => unknown)('imageuploader.rotatecw')
        );
        expect(xhrLog).toHaveLength(1);
        expect(xhrLog[0].url).toBe('https://example.test/cms/contenteditor/image/rotate');
        expect(xhrLog[0].headers['X-CSRF-TOKEN']).toBe('test-csrf-token-123');
        expect(xhrLog[0].body?.get('direction')).toBe('CW');
        expect(xhrLog[0].body?.get('filePath')).toBe('/hero/pic.png');

        // Uploading SVG sets vector mode and skips rotation
        setImageProbeHandler(() => {});
        xhrLog.length = 0;
        (imgDialog.dispatchEvent as (ev: unknown) => void)(
            (imgDialog.createEvent as (n: string, d: unknown) => unknown)('imageuploader.fileready', { file: { name: 'logo.svg' } })
        );
        expect(domEl.getAttribute('class')).toContain('ct-image-dialog--vector');
        xhrLog.length = 0;
        (imgDialog.dispatchEvent as (ev: unknown) => void)(
            (imgDialog.createEvent as (n: string) => unknown)('imageuploader.rotateccw')
        );
        expect(xhrLog).toHaveLength(0);

        (imgDialog.unmount as () => void)();
    });
});
