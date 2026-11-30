/**
 * Saving a CSV — once, for every export in the app.
 *
 * There were seven copies of this: the books ledger, closing stock, the
 * product import template, the product export, the menu template, the
 * product-sales report and the accounting journal. Seven copies meant seven
 * answers to the same four questions, and they disagreed on all of them:
 *
 *  - **The BOM.** Only the product export wrote one. Excel reads a .csv as
 *    the system codepage unless the file opens with U+FEFF, so every other
 *    export handed a Zambian shop "CafÃ©" and "K" rendered as a box the
 *    moment a name left ASCII.
 *  - **Revoking the URL.** Five revoked it on the next line after `click()`.
 *    The click only *queues* the download; revoking synchronously can pull
 *    the blob out from under it, which is the "nothing happened" bug people
 *    report on Firefox and never reproduce on the machine it was built on.
 *  - **Attaching the anchor.** Three appended to `<body>` first, four did
 *    not — and an anchor that is not in the document does not reliably fire
 *    its click in Firefox.
 *  - **Escaping.** Four different escapers, one of which quoted every cell
 *    and none of which handled a lone `\r`.
 *
 * So the answers live here. `downloadCsv` takes rows and does the rest.
 */

/**
 * One cell, escaped per RFC 4180.
 *
 * A leading `=`, `+`, `-` or `@` is also quoted and prefixed with a tab:
 * Excel treats such a cell as a formula, and a product named "=cmd|..." in a
 * file a shopkeeper opens is the CSV-injection bug. The tab is stripped by
 * Excel on display, so the text still reads as it was typed.
 */
export const csvCell = (value: unknown): string => {
    const raw = value === null || value === undefined ? '' : String(value);
    const text = /^[=+\-@]/.test(raw) ? `\t${raw}` : raw;
    return /["',\r\n\t]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Rows to a CSV body. CRLF line endings, which is what RFC 4180 and Excel want. */
export const toCsv = (rows: readonly (readonly unknown[])[]): string =>
    rows.map(row => row.map(csvCell).join(',')).join('\r\n');

/**
 * Hand the browser a file to save.
 *
 * Exported on its own because a few callers already hold a built string (a
 * template literal, a server-rendered export) and should not have to take it
 * apart into rows to use the same save path.
 */
export const downloadTextFile = (
    filename: string,
    content: string,
    mimeType = 'text/csv;charset=utf-8',
): void => {
    // The BOM goes in as its own blob part so it is never escaped into the
    // body by a caller that re-reads the string.
    const blob = new Blob(['\ufeff', content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    // Give the download a turn of the event loop to take the blob.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Build and save a CSV from rows. The one export path. */
export const downloadCsv = (
    filename: string,
    rows: readonly (readonly unknown[])[],
): void => downloadTextFile(filename, toCsv(rows));
