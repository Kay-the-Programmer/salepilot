/**
 * Printing a piece of the page — once, for everything that prints.
 *
 * There were four copies: the receipt, the customer statement, the sales
 * invoice and the product label. They all opened a pop-up, wrote a document
 * into it and called `print()`, and they disagreed on the three things that
 * decide whether paper comes out:
 *
 *  - **A blocked pop-up.** Only the receipt noticed `window.open` returning
 *    null and said so. The other three returned silently, so a shopkeeper
 *    with a pop-up blocker pressed Print, watched nothing happen, and had no
 *    way to find out why.
 *  - **Waiting.** Two waited 250ms before printing, one printed on the next
 *    line. A document that has only just been written has not laid out or
 *    decoded its images yet, so printing immediately is how a label comes
 *    out of the printer half-empty.
 *  - **Canvases.** A `<canvas>` copied through `innerHTML` is always blank —
 *    the markup carries the element, never the bitmap. The receipt knew this
 *    and swapped its barcode for a data-URL `<img>` first; the label printer
 *    did not, so every barcode label printed with an empty box where the
 *    barcode should be. That is the bug this consolidation was worth doing
 *    for, and `snapshotForPrint` below is the fix.
 */

/** How long to wait for images before printing anyway, rather than hang. */
const IMAGE_TIMEOUT_MS = 3000;

/**
 * Take the printable HTML out of a live element.
 *
 * Every `<canvas>` is replaced by an `<img>` holding its current pixels, so
 * barcodes and QR codes survive the copy into the print window.
 */
export const snapshotForPrint = (source: HTMLElement): string => {
    const clone = source.cloneNode(true) as HTMLElement;
    const liveCanvases = source.querySelectorAll('canvas');
    const clonedCanvases = clone.querySelectorAll('canvas');

    clonedCanvases.forEach((canvas, index) => {
        const live = liveCanvases[index];
        if (!live) return;
        let dataUrl = '';
        try {
            dataUrl = live.toDataURL();
        } catch {
            // A canvas tainted by a cross-origin image cannot be read. Leaving
            // the blank canvas in place is no worse than what it replaces.
            return;
        }
        const img = document.createElement('img');
        img.src = dataUrl;
        img.style.maxWidth = '100%';
        img.style.height = 'auto';
        canvas.parentNode?.replaceChild(img, canvas);
    });

    return clone.innerHTML;
};

export interface PrintHtmlOptions {
    /** The print window's document title — what most browsers name the PDF. */
    title: string;
    /** The body markup. Pass `snapshotForPrint(el)` when it comes off the page. */
    body: string;
    /** CSS for the print document. It has no access to the app's stylesheets. */
    styles?: string;
    /** Pop-up size, where a surface wants a narrower one (a receipt, say). */
    width?: number;
    height?: number;
    /** Told to the user when the browser blocks the pop-up. */
    onBlocked?: (message: string) => void;
}

const BLOCKED_MESSAGE =
    "Could not open the print window. Please allow pop-ups for this site and try again.";

/**
 * Open a print window, wait for it to be ready, print it and close it.
 *
 * Returns false when the pop-up was blocked — the one failure a caller may
 * want to react to beyond the message.
 */
export const printHtml = ({
    title, body, styles = '', width = 800, height = 600, onBlocked,
}: PrintHtmlOptions): boolean => {
    const win = window.open('', '', `height=${height},width=${width}`);
    if (!win) {
        onBlocked?.(BLOCKED_MESSAGE);
        return false;
    }

    win.document.write(
        `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
        `<title>${title}</title><style>${styles}</style></head>` +
        `<body>${body}</body></html>`,
    );
    win.document.close();
    win.focus();

    // Print once the document has laid out and its images have decoded —
    // not on a fixed timer, which is a guess that is too long on a desktop
    // and still too short on a slow machine. The timeout is only a floor so
    // a broken image URL cannot leave the window open forever.
    const images = Array.from(win.document.images);
    const pending = images.filter(img => !img.complete);

    let printed = false;
    const go = () => {
        if (printed || win.closed) return;
        printed = true;
        win.print();
        win.close();
    };

    if (pending.length === 0) {
        // Still a frame, so layout has happened before the print dialog reads it.
        win.requestAnimationFrame(() => win.requestAnimationFrame(go));
    } else {
        let left = pending.length;
        const done = () => { if (--left <= 0) go(); };
        pending.forEach(img => {
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
        });
        window.setTimeout(go, IMAGE_TIMEOUT_MS);
    }

    return true;
};

export default printHtml;
