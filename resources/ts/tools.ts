import type { ContentEditNode, ContentToolsToolClass } from './types';
import { splitClassNames } from './utils';

function extendTool(
    ParentRef: ContentToolsToolClass,
    name: string,
    label: string,
    icon: string,
    tagName?: string
): ContentToolsToolClass {
    const Parent = ParentRef as unknown as {
        new (...args: unknown[]): unknown;
        prototype: object;
        [key: string]: unknown;
    };

    function CustomTool(this: unknown, ...args: unknown[]) {
        return Parent.apply(this, args);
    }

    for (const key of Object.keys(Parent)) {
        (CustomTool as unknown as Record<string, unknown>)[key] = Parent[key];
    }

    const prototype = Object.create(Parent.prototype) as { constructor: unknown };
    prototype.constructor = CustomTool;
    CustomTool.prototype = prototype;

    const tool = CustomTool as unknown as ContentToolsToolClass;
    ContentTools.ToolShelf.stow(tool, icon);
    tool.label = label;
    tool.icon = icon;
    if (tagName) {
        tool.tagName = tagName;
    }

    ContentTools.Tools[name] = tool;
    return tool;
}

/**
 * Allow Style Palettes with multiple space-separated CSS classes (e.g. "btn btn-primary")
 * without throwing DOMException in classList.add/remove.
 */
export function setupMultiClassSupport(): void {
    const originalDomAdd = ContentEdit.addCSSClass;
    ContentEdit.addCSSClass = function (domElement: HTMLElement, className: string): void {
        const tokens = splitClassNames(className);
        if (tokens.length <= 1) {
            return originalDomAdd.call(ContentEdit, domElement, className);
        }
        for (const token of tokens) {
            originalDomAdd.call(ContentEdit, domElement, token);
        }
    };

    const originalDomRemove = ContentEdit.removeCSSClass;
    ContentEdit.removeCSSClass = function (domElement: HTMLElement, className: string): void {
        const tokens = splitClassNames(className);
        if (tokens.length <= 1) {
            return originalDomRemove.call(ContentEdit, domElement, className);
        }
        for (const token of tokens) {
            originalDomRemove.call(ContentEdit, domElement, token);
        }
    };

    const originalElHas = ContentEdit.Element.prototype.hasCSSClass;
    ContentEdit.Element.prototype.hasCSSClass = function (this: ContentEditNode, className: string): boolean {
        const tokens = splitClassNames(className);
        if (tokens.length <= 1) {
            return originalElHas.call(this, className);
        }
        return tokens.every((token) => originalElHas.call(this, token));
    };

    const originalElAdd = ContentEdit.Element.prototype.addCSSClass;
    ContentEdit.Element.prototype.addCSSClass = function (this: ContentEditNode, className: string): unknown {
        const tokens = splitClassNames(className);
        if (tokens.length <= 1) {
            return originalElAdd.call(this, className);
        }
        let result: unknown;
        for (const token of tokens) {
            result = originalElAdd.call(this, token);
        }
        return result;
    };

    const originalElRemove = ContentEdit.Element.prototype.removeCSSClass;
    ContentEdit.Element.prototype.removeCSSClass = function (this: ContentEditNode, className: string): unknown {
        const tokens = splitClassNames(className);
        if (tokens.length <= 1) {
            return originalElRemove.call(this, className);
        }
        let result: unknown;
        for (const token of tokens) {
            result = originalElRemove.call(this, token);
        }
        return result;
    };
}

function registerHorizontalRuleTool(): void {
    // Ensure <hr> tags parse back as removable/draggable Static elements
    ContentEdit.TagNames.get().register(ContentEdit.Static, 'hr');

    const hrTool = extendTool(ContentTools.Tool, 'HorizontalRule', 'Horizontal rule', 'hr');

    (hrTool as unknown as { canApply: (element: ContentEditNode) => boolean }).canApply = function (
        element: ContentEditNode
    ): boolean {
        return Boolean(element && !element.isFixed() && element.parent());
    };

    hrTool.apply = function (
        this: ContentToolsToolClass,
        element: ContentEditNode,
        selection: unknown,
        callback: (applied: boolean) => void
    ): void {
        const toolDetail = { tool: this, element, selection };
        if (!this.dispatchEditorEvent('tool-apply', toolDetail)) {
            return;
        }

        const hr = new ContentEdit.Static('hr', {}, '');
        const [node, index] = this._insertAt(element);
        node.parent()?.attach(hr, index);
        callback(true);
        this.dispatchEditorEvent('tool-applied', toolDetail);
    };
}

export function registerCustomTools(): void {
    // Allow style attribute on elements
    ContentTools.RESTRICTED_ATTRIBUTES['*'] = [];

    // Use WCAG2 semantic tags for bold and italic
    ContentTools.Tools.Bold.tagName = 'strong';
    ContentTools.Tools.Italic.tagName = 'em';

    setupMultiClassSupport();

    extendTool(ContentTools.Tools.Heading, 'Subheading3', 'Subheading3', 'subheading3', 'h3');
    extendTool(ContentTools.Tools.Heading, 'Subheading4', 'Subheading4', 'subheading4', 'h4');
    extendTool(ContentTools.Tools.Heading, 'Subheading5', 'Subheading5', 'subheading5', 'h5');
    extendTool(ContentTools.Tools.Heading, 'Small', 'Small', 'small', 'small');
    registerHorizontalRuleTool();
}
