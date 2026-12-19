import type { StoreSettings } from '../../types';
import {
    PDF_MARGIN, PDF_NAVY, createPdf, drawPdfFooterAsync, drawPdfHeader, drawPdfTable,
    loadStoreLogo, pdfFileName, pdfMoney, savePdf,
} from '../../utils/pdfDocument';
import { niceDate } from '../../utils/date';
import {
    byMonth, groupExpenses, monthName, periodDates, sumOf,
    type DayRange, type ExpenseGroup, type ExpenseNames, type ExpenseRow,
} from './expenseReport';

export interface ExpenseReport {
    rows: ExpenseRow[];
    range: DayRange;
    settings: StoreSettings | null;
    names: ExpenseNames;
    /** What was filtered on, e.g. "Category: Rent". Printed, so a part is never read as the whole. */
    filters?: string[];
    /** Every expense, after the totals. */
    list?: boolean;
    /** The owner's report breaks spending down by category, the books by ledger account. */
    groupBy?: { title: string; of: (row: ExpenseRow) => string };
}

/** autoTable does not give a footer its column's alignment; the figures must line up. */
const alignFoot = (columns: number[]) => (data: any) => {
    if (data.section === 'foot' && columns.includes(data.column.index)) data.cell.styles.halign = 'right';
};

/** The expense report as an A4 PDF: what was spent, on what, how, and each one. */
export const buildExpenseReportPdf = async (report: ExpenseReport) => {
    const { rows, range, settings, names, filters = [], list = true } = report;
    const groupBy = report.groupBy ?? { title: 'Category', of: names.category };
    const money = (n: number) => pdfMoney(n, settings);
    const pdf = createPdf();
    const total = sumOf(rows);

    let y = drawPdfHeader(pdf, {
        title: 'Expense Report',
        settings,
        logo: await loadStoreLogo(settings),
        meta: [periodDates(range), ...filters],
    });

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.setTextColor(110);
    pdf.text('Total spent', PDF_MARGIN, y + 4);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(22);
    pdf.setTextColor(PDF_NAVY[0], PDF_NAVY[1], PDF_NAVY[2]);
    pdf.text(money(total), PDF_MARGIN, y + 28);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.setTextColor(110);
    pdf.text(`${rows.length} expense${rows.length === 1 ? '' : 's'}`, PDF_MARGIN, y + 44);
    y += 74;

    /** A heading never sits alone at the foot of a page. */
    const heading = (text: string) => {
        if (y > pdf.internal.pageSize.getHeight() - 130) { pdf.addPage(); y = PDF_MARGIN + 12; }
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(12);
        pdf.setTextColor(30);
        pdf.text(text, PDF_MARGIN, y);
        y += 10;
    };
    const footStyles = {
        fontStyle: 'bold' as const, textColor: 30, lineColor: PDF_NAVY,
        lineWidth: { top: 0.8, bottom: 0, left: 0, right: 0 },
    };

    const totals = (title: string, column: string, groups: ExpenseGroup[], name = (key: string) => key) => {
        heading(title);
        y = drawPdfTable(pdf, {
            startY: y,
            head: [[column, 'Expenses', 'Amount', 'Share']],
            body: groups.map(g => [name(g.key), String(g.count), money(g.total), `${(g.share * 100).toFixed(1)}%`]),
            foot: [['Total', String(rows.length), money(total), '100.0%']],
            showFoot: 'lastPage',
            footStyles,
            columnStyles: {
                1: { halign: 'right', cellWidth: 70 },
                2: { halign: 'right', cellWidth: 110 },
                3: { halign: 'right', cellWidth: 60 },
            },
            didParseCell: alignFoot([1, 2, 3]),
        }) + 30;
    };

    if (rows.length) {
        totals(`By ${groupBy.title.toLowerCase()}`, groupBy.title, groupExpenses(rows, groupBy.of));
        const months = byMonth(rows);
        if (months.length > 1) totals('By month', 'Month', months, monthName);
        const paid = groupExpenses(rows, names.paidBy);
        if (paid.length > 1) totals('How it was paid', 'Paid by', paid);
    }

    if (list && rows.length) {
        heading('Every expense');
        drawPdfTable(pdf, {
            startY: y,
            head: [['Date', 'Description', groupBy.title, 'Paid by', 'Recorded by', 'Amount']],
            // Oldest first: a report is read forwards, unlike the screen.
            body: [...rows].reverse().map(r => [
                niceDate(r.date.slice(0, 10)),
                r.reference ? `${r.description}\nRef: ${r.reference}` : r.description,
                groupBy.of(r), names.paidBy(r), names.person(r), money(r.amount),
            ]),
            foot: [['Total', '', '', '', '', money(total)]],
            showFoot: 'lastPage',
            footStyles,
            styles: { fontSize: 8, cellPadding: 5, textColor: 40 },
            columnStyles: {
                0: { cellWidth: 70 }, 2: { cellWidth: 80 }, 3: { cellWidth: 76 },
                4: { cellWidth: 72 }, 5: { halign: 'right', cellWidth: 78 },
            },
            rowPageBreak: 'avoid',
            didParseCell: alignFoot([5]),
        });
    }

    await drawPdfFooterAsync(pdf, settings);
    return pdf;
};

export const downloadExpenseReport = async (report: ExpenseReport) => {
    const { from, to } = report.range;
    const dates = from && to ? (from === to ? from : `${from}_to_${to}`) : 'all time';
    savePdf(await buildExpenseReportPdf(report), pdfFileName('Expense Report', report.settings, dates));
};
