import type { ContentEditTextInstance } from './types';

let emptyParagraphsEnabled = false;

export function enableEmptyParagraphs(): void {
    if (emptyParagraphsEnabled) {
        return;
    }
    emptyParagraphsEnabled = true;

    const originalBlur = ContentEdit.Text.prototype.blur;
    ContentEdit.Text.prototype.blur = function (this: ContentEditTextInstance) {
        if (this.tagName() === 'p' && !this.isFixed()) {
            if (this.isMounted()) {
                this._syncContent();
                if (!document.documentMode && !/Edge/.test(navigator.userAgent)) {
                    this._domElement.blur();
                }
                this._domElement.removeAttribute('contenteditable');
            }
            return ContentEdit.Element.prototype.blur.call(this);
        }
        return originalBlur.call(this);
    };

    const originalKeyReturn = ContentEdit.Text.prototype._keyReturn;
    ContentEdit.Text.prototype._keyReturn = function (this: ContentEditTextInstance, ev: KeyboardEvent) {
        if (this.tagName() !== 'p' || this.isFixed()) {
            return originalKeyReturn.call(this, ev);
        }

        ev.preventDefault();

        let selection = ContentSelect.Range.query(this._domElement);
        const [start, end] = selection.get();
        const tip = this.content.substring(0, start);
        const tail = this.content.substring(end);

        if (Boolean(ev.shiftKey) !== Boolean(ContentEdit.PREFER_LINE_BREAKS)) {
            let insertAt = start;
            let lineBreakStr = '<br>';
            if (this.content.length() === insertAt) {
                if (this.content.length() === 0 || !this.content.characters[insertAt - 1].isTag('br')) {
                    lineBreakStr = '<br><br>';
                }
            }
            this.content = this.content.insert(
                insertAt,
                new HTMLString.String(lineBreakStr, true),
                true
            );
            this.updateInnerHTML();
            insertAt += 1;
            selection = new ContentSelect.Range(insertAt, insertAt);
            selection.select(this.domElement());
            this.taint();
            return;
        }

        if (this.can('spawn')) {
            this.content = tip.trim();
            this.updateInnerHTML();

            const element = new this.constructor('p', {}, tail.trim());
            const parent = this.parent();
            if (parent) {
                parent.attach(element, parent.children.indexOf(this) + 1);
            }
            element.focus();
            selection = new ContentSelect.Range(0, 0);
            selection.select(element.domElement());
            this.taint();
        }
    };

    const originalHtml = ContentEdit.Text.prototype.html;
    ContentEdit.Text.prototype.html = function (this: ContentEditTextInstance, indent?: string): string {
        if (this.tagName() === 'p' && !this.isFixed()) {
            const prefix = indent ?? '';
            if (!this._lastCached || (this._modified !== undefined && this._lastCached < this._modified)) {
                const content = ContentEdit.TRIM_WHITESPACE
                    ? this.content.copy().trim()
                    : this.content.copy();
                content.optimize();
                this._lastCached = Date.now();
                this._cached = content.html();
            }
            const le = ContentEdit.LINE_ENDINGS;
            const attrs = this._attributesToString();
            const parent = this.parent();
            const keepEmpty = !parent || parent.children.length > 1;
            const inner = this._cached || (keepEmpty ? '<br>' : '');
            return (
                `${prefix}<${this._tagName}${attrs}>${le}` +
                `${prefix}${ContentEdit.INDENT}${inner}${le}` +
                `${prefix}</${this._tagName}>`
            );
        }
        return originalHtml.call(this, indent);
    };
}
