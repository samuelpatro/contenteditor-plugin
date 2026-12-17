import type { ContentToolsToolClass } from './types';

function extendHeadingTool(name: string, label: string, icon: string, tagName: string): void {
    const Parent = ContentTools.Tools.Heading as unknown as {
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

    CustomTool.prototype = Object.create(Parent.prototype);
    CustomTool.prototype.constructor = CustomTool;

    const tool = CustomTool as unknown as ContentToolsToolClass;
    ContentTools.ToolShelf.stow(tool, icon);
    tool.label = label;
    tool.icon = icon;
    tool.tagName = tagName;

    ContentTools.Tools[name] = tool;
}

export function registerCustomTools(): void {
    // Allow style attribute on elements
    ContentTools.RESTRICTED_ATTRIBUTES['*'] = [];

    // Use WCAG2 semantic tags for bold and italic
    ContentTools.Tools.Bold.tagName = 'strong';
    ContentTools.Tools.Italic.tagName = 'em';

    extendHeadingTool('Subheading3', 'Subheading3', 'subheading3', 'h3');
    extendHeadingTool('Subheading4', 'Subheading4', 'subheading4', 'h4');
    extendHeadingTool('Subheading5', 'Subheading5', 'subheading5', 'h5');
    extendHeadingTool('Small', 'Small', 'small', 'small');
}
