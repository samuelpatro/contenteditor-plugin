const HTML5_VIDEO_MIME_TYPES: Record<string, string> = {
    mp4: 'video/mp4',
    m4v: 'video/mp4',
    webm: 'video/webm',
    ogv: 'video/ogg',
    ogg: 'video/ogg',
};

export function isSafeMediaUrl(url: string | null | undefined): boolean {
    if (!url || typeof url !== 'string') {
        return false;
    }
    const trimmed = url.trim();
    if (!trimmed) {
        return false;
    }
    if (trimmed.startsWith('/')) {
        return true;
    }
    return /^https?:\/\//i.test(trimmed);
}

export function isSafeImageUrl(url: string | null | undefined): boolean {
    if (!url || typeof url !== 'string') {
        return false;
    }
    const trimmed = url.trim();
    if (!trimmed || /[\s"'<>]/.test(trimmed)) {
        return false;
    }
    if (trimmed.startsWith('/')) {
        return true;
    }
    return /^https?:\/\//i.test(trimmed);
}

export function getHtml5VideoMimeType(url: string | null | undefined): string | null {
    if (!url || typeof url !== 'string') {
        return null;
    }
    const cleanPath = url.trim().split('#')[0].split('?')[0].toLowerCase();
    const match = cleanPath.match(/\.([a-z0-9]+)$/);
    if (!match) {
        return null;
    }
    return HTML5_VIDEO_MIME_TYPES[match[1]] ?? null;
}

export function extractAltFromUrl(url: string): string {
    const cleanPath = url.trim().split('#')[0].split('?')[0];
    const segments = cleanPath.split('/');
    const filename = segments[segments.length - 1] || '';
    try {
        return decodeURIComponent(filename);
    } catch {
        return filename;
    }
}

/**
 * ContentTools 1.5+ outputs outer HTML for Fixture regions (e.g. "<h3 data-fixture ...>Text</h3>").
 * Unwrap the single outer fixture element so only inner HTML is saved to the content file.
 */
export function unwrapFixtureHtml(html: string, expectedTag?: string): string {
    if (!html || typeof html !== 'string') {
        return '';
    }

    const trimmed = html.trim();
    if (!trimmed.startsWith('<')) {
        return trimmed;
    }

    const normalizedExpected = expectedTag ? expectedTag.toLowerCase() : null;

    // Prefer DOM parsing when real browser DOM parsing is available
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        const container = document.createElement('div');
        container.innerHTML = trimmed;
        if (
            container.children &&
            container.children.length === 1 &&
            container.firstElementChild
        ) {
            const first = container.firstElementChild;
            const childTag = first.tagName.toLowerCase();
            if (!normalizedExpected || childTag === normalizedExpected) {
                return first.innerHTML.trim();
            }
        }
    }

    // Fallback for non-parsing DOM environments
    const match = trimmed.match(/^<([a-z][a-z0-9-]*)\b[^>]*>([\s\S]*)<\/\1>$/i);
    if (match) {
        const matchedTag = match[1].toLowerCase();
        if (!normalizedExpected || matchedTag === normalizedExpected) {
            return match[2].trim();
        }
    }

    return trimmed;
}

export function getEndpointUrl(path: string): string {
    const configuredBase =
        typeof window !== 'undefined' && window.contentEditorConfig?.baseUrl
            ? window.contentEditorConfig.baseUrl
            : `${document.location.origin}/contenteditor`;
    const base = configuredBase.replace(/\/+$/, '');
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `${base}${normalizedPath}`;
}

export function getCsrfToken(): string | null {
    if (typeof window !== 'undefined' && window.contentEditorConfig?.csrfToken) {
        return window.contentEditorConfig.csrfToken;
    }
    if (typeof document !== 'undefined') {
        const meta = document.querySelector('meta[name="csrf-token"]');
        const content = meta?.getAttribute('content');
        if (content) {
            return content;
        }
    }
    return null;
}

export function findRegionElement(fileName: string): HTMLElement | null {
    const elements = document.querySelectorAll<HTMLElement>('[data-file]');
    for (let i = 0; i < elements.length; i++) {
        if (elements[i].getAttribute('data-file') === fileName) {
            return elements[i];
        }
    }
    return null;
}

export function parseDataTools(
    dataTools: string | undefined,
    defaultTools: string[][],
    allTools: string[][],
    isFixed: boolean
): string[][] {
    const trimmed = typeof dataTools === 'string' ? dataTools.trim() : undefined;
    let tools: string[][];

    switch (trimmed) {
        case '':
        case undefined:
            tools = defaultTools;
            break;
        case '*':
            tools = allTools;
            break;
        default:
            tools = [
                trimmed
                    .split(',')
                    .map((tool) => tool.trim())
                    .filter(Boolean),
            ];
    }

    if (isFixed && trimmed === '*') {
        return [['undo', 'redo', 'remove']];
    }

    return tools;
}

export function splitClassNames(className: string | null | undefined): string[] {
    if (!className || typeof className !== 'string') {
        return [];
    }
    return className
        .trim()
        .split(/\s+/)
        .filter(Boolean);
}

export function isSvgPath(path: string | null | undefined): boolean {
    if (!path || typeof path !== 'string') {
        return false;
    }
    const clean = path.trim().split('#')[0].split('?')[0].toLowerCase();
    return clean.endsWith('.svg');
}

let activeBlockFolder: string | null = null;

export function setActiveBlockFolder(folder: string | null | undefined): void {
    const trimmed = typeof folder === 'string' ? folder.trim() : '';
    activeBlockFolder = trimmed !== '' ? trimmed : null;
}

export function getActiveBlockFolder(): string | null {
    return activeBlockFolder;
}

