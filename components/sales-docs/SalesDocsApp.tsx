import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User, StoreSettings, Customer, Product, Sale } from '../../types';
import { api } from '../../services/api';
import { formatCurrency } from '../../utils/currency';
import { niceDate, toDateInputValue } from '../../utils/date';
import { announceLogoUpdate } from '../../utils/storeEvents';
import { useToast } from '../../contexts/ToastContext';
import { useConfirm } from '../ui/useConfirm';
import AppShell, { AppShellNavItem } from '../standalone/AppShell';
import { Banner } from '../standalone/AppKit';
import DocList from './DocList';
import DocDetail from './DocDetail';
import DocEditor from './DocEditor';
import { asDuplicate } from './docModel';
import { DocStatus, DocType, DOC_ICON, DOC_LABEL, DOC_TYPES, SalesDocument, STATUS_LABEL } from './types';
import './salesDocs.css';

interface SalesDocsAppProps {
    user: User;
    storeSettings: StoreSettings | null;
    customers: Customer[];
    products: Product[];
    onExit: () => void;
    onLogout: () => void;
}

const NAV: AppShellNavItem<DocType>[] = DOC_TYPES.map(t => ({
    id: t,
    label: DOC_LABEL[t],
    icon: DOC_ICON[t],
}));

/**
 * Quotations & invoices.
 *
 * A document here is paperwork, not a ledger entry: creating or issuing one
 * changes no stock and posts nothing to the books. When the customer commits,
 * "Issue invoice" posts through the normal `/sales` endpoint — the single place
 * revenue, tax, COGS and stock are handled — and the document is then linked to
 * that sale. That keeps one definition of revenue across the app.
 *
 * This file now holds only the data and the four verbs. The chrome is
 * `AppShell`, the same frame the other standalone apps use — it used to be a
 * hand-copied navigation rail whose mobile menu listed two of the four document
 * types, so on a phone you could not reach delivery notes or receipts at all.
 * The screens are `DocList`, `DocDetail` and `DocEditor`, and everything they
 * are drawn with comes from the shared app kit rather than from inline Tailwind
 * against variables that only existed inside a wrapper div.
 */
export const SalesDocsApp: React.FC<SalesDocsAppProps> = ({
    user, storeSettings, customers, products, onExit, onLogout,
}) => {
    const { showToast } = useToast();
    const { confirm } = useConfirm();

    const [tab, setTab] = useState<DocType>('quotation');
    const [docs, setDocs] = useState<SalesDocument[]>([]);
    const [selected, setSelected] = useState<SalesDocument | null>(null);
    const [editing, setEditing] = useState<SalesDocument | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const canDelete = user.role === 'admin' || user.role === 'superadmin';
    // Owners/admins manage the company logo that heads every document.
    const canBrand = canDelete;

    const [logoUrl, setLogoUrl] = useState<string>(storeSettings?.logoUrl || '');
    const [uploadingLogo, setUploadingLogo] = useState(false);
    useEffect(() => { setLogoUrl(storeSettings?.logoUrl || ''); }, [storeSettings]);

    // The parent's copy of the settings can be a render behind an upload, so the
    // freshest logo is merged in here — it's what the PDF and preview both read.
    const settings = useMemo(
        () => (storeSettings ? ({ ...storeSettings, logoUrl } as StoreSettings) : storeSettings),
        [storeSettings, logoUrl],
    );

    const money = useCallback(
        (n: number | string | undefined) => formatCurrency(n, settings),
        [settings],
    );

    const uploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setUploadingLogo(true);
        setError(null);
        try {
            const fd = new FormData();
            fd.append('logo', file);
            const r: any = await api.postFormData('/settings/logo', fd);
            setLogoUrl(r?.logoUrl || '');
            if (r?.logoUrl) announceLogoUpdate(r.logoUrl);
            showToast('Logo updated. It now heads your quotations and invoices.', 'success');
        } catch (err: any) {
            setError(err?.message || 'Could not upload the logo.');
        } finally {
            setUploadingLogo(false);
        }
    };

    /**
     * How many documents of a type are loaded, against how many there are.
     *
     * Zero means all of them. It is only ever non-zero on a shop with years of
     * paperwork, and it exists because the alternative is lying: the figures
     * above the list and the total under it are worked out from what is
     * loaded, so a list that quietly stopped at the first page would also
     * quietly understate "this month" and the value of everything live.
     */
    const [capped, setCapped] = useState(0);

    /**
     * Every document of this type, not the first page of them.
     *
     * The list used to ask for 100 and take whatever came back. The server has
     * always returned `totalCount`, and has always accepted an offset, so a
     * shop with 140 quotations had 40 of them simply missing from the app —
     * with nothing on screen to say so. It pages until it has them all, in the
     * largest pages the server allows, and stops at a ceiling so that one
     * enormous store cannot sit on a spinner for a minute.
     */
    const load = useCallback(async (type: DocType) => {
        const PAGE = 200;   // the server's own maximum
        const CEILING = 2000;
        try {
            const all: SalesDocument[] = [];
            let total = 0;
            for (let offset = 0; offset < CEILING; offset += PAGE) {
                const data = await api.get<{ items: SalesDocument[]; totalCount?: number }>(
                    `/sales-documents?type=${type}&limit=${PAGE}&offset=${offset}`,
                );
                const page = data.items || [];
                all.push(...page);
                total = Number(data.totalCount) || all.length;
                // A short page means the end, whatever the count says.
                if (page.length < PAGE || all.length >= total) break;
            }
            setDocs(all);
            setCapped(all.length < total ? total : 0);
        } catch (e: any) {
            // Clearing matters: leaving the previous type's documents on screen
            // under the new type's heading is worse than an empty list, because
            // it reads as real.
            setDocs([]);
            setCapped(0);
            setError(e?.message || 'Could not load documents.');
        }
    }, []);

    useEffect(() => {
        (async () => {
            setLoading(true);
            await load(tab);
            setLoading(false);
        })();
    }, [tab, load]);

    const openDocument = async (id: string) => {
        try {
            setSelected(await api.get<SalesDocument>(`/sales-documents/${id}`));
        } catch (e: any) {
            setError(e?.message || 'Could not open the document.');
        }
    };

    const refreshAfterChange = async (id?: string) => {
        await load(tab);
        if (id) await openDocument(id);
    };

    const changeStatus = async (doc: SalesDocument, status: DocStatus) => {
        setBusy(true);
        try {
            await api.patch(`/sales-documents/${doc.id}/status`, { status });
            await refreshAfterChange(doc.id);
            showToast(`${doc.number} marked ${STATUS_LABEL[status].toLowerCase()}.`, 'success');
        } catch (e: any) {
            setError(e?.message || 'Could not update the document.');
        } finally {
            setBusy(false);
        }
    };

    const convertToInvoice = async (doc: SalesDocument) => {
        setBusy(true);
        try {
            const invoice = await api.post<SalesDocument>(`/sales-documents/${doc.id}/convert-to-invoice`, {});
            setTab('invoice');
            await load('invoice');
            await openDocument(invoice.id);
            showToast(`${doc.number} became ${invoice.number}. Issue it when you are ready.`, 'success');
        } catch (e: any) {
            setError(e?.message || 'Could not convert the quotation.');
        } finally {
            setBusy(false);
        }
    };

    /**
     * Turn an invoice into a real sale.
     *
     * Two steps on purpose: the sale goes through `/sales` (stock, revenue, tax,
     * COGS, receivable) and then the document is linked to it. The transaction id
     * is derived from the document, so if the browser dies between the two calls
     * a retry hits the server's duplicate guard instead of recording the sale
     * twice — and the link step is idempotent.
     */
    const convertToSale = async (doc: SalesDocument) => {
        // The customer owes from today, so the date they must pay by cannot be
        // missing or already gone. Straight to the editor, where it is changed.
        if (!doc.validUntil || doc.validUntil.slice(0, 10) < toDateInputValue(new Date())) {
            showToast(doc.validUntil ? 'The due date has passed. Choose a new one, then issue it.' : 'Choose a due date, then issue it.', 'warning');
            setEditing(doc);
            return;
        }
        const ok = await confirm({
            title: `Issue ${doc.number}?`,
            message: `${doc.customerName} will owe ${money(doc.total)}, due ${niceDate(doc.validUntil.slice(0, 10))}. `
                + 'The goods come off stock, the amount shows under Customers owe you, and the invoice can no longer be edited.',
            confirmLabel: 'Issue invoice',
        });
        if (!ok) return;

        setBusy(true);
        setError(null);
        const transactionId = `doc-${doc.id}`;
        try {
            const cart = (doc.items || []).map(item => ({
                productId: item.productId || '',
                name: item.name,
                sku: item.sku || '',
                price: Number(item.unitPrice),
                quantity: Number(item.quantity),
            }));

            const payload: Partial<Sale> = {
                transactionId,
                timestamp: new Date().toISOString(),
                cart: cart as any,
                subtotal: Number(doc.subtotal),
                tax: Number(doc.tax),
                discount: Number(doc.discount),
                total: Number(doc.total),
                amountPaid: 0,
                paymentStatus: 'unpaid',
                customerId: doc.customerId || undefined,
                customerName: doc.customerName,
                dueDate: doc.validUntil,
            };

            try {
                await api.post('/sales', payload);
            } catch (e: any) {
                // 409 = this document's sale is already recorded (a retry after a
                // lost response). Fall through and link it.
                const already = e?.body?.code === 'ALREADY_RECORDED';
                if (!already) throw e;
            }

            await api.post(`/sales-documents/${doc.id}/link-sale`, { saleId: transactionId });
            await refreshAfterChange(doc.id);
            showToast(`${doc.number} issued. ${doc.customerName} now owes ${money(doc.total)}.`, 'success');
        } catch (e: any) {
            setError(e?.message || 'Could not issue the invoice.');
        } finally {
            setBusy(false);
        }
    };

    const removeDocument = async (doc: SalesDocument) => {
        const ok = await confirm({
            title: `Delete ${doc.number}?`,
            message: 'This cannot be undone.',
            confirmLabel: 'Delete',
            danger: true,
        });
        if (!ok) return;
        setBusy(true);
        try {
            await api.delete(`/sales-documents/${doc.id}`);
            setSelected(null);
            await load(tab);
            showToast(`${doc.number} deleted.`, 'success');
        } catch (e: any) {
            setError(e?.message || 'Could not delete the document.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <AppShell
            user={user}
            route="quotes"
            navLabel="Quotes and invoices navigation"
            brandLabel="Quotes & Invoices"
            nav={NAV}
            active={tab}
            onNavigate={t => { setTab(t); setSelected(null); }}
            onExit={onExit}
            onLogout={onLogout}
        >
            {error && (
                <div style={{ maxWidth: 1040, margin: '16px auto 0', padding: '0 16px' }}>
                    <Banner tone="bad" icon="error" onDismiss={() => setError(null)}>{error}</Banner>
                </div>
            )}

            {capped > 0 && (
                <div style={{ maxWidth: 1040, margin: '16px auto 0', padding: '0 16px' }}>
                    <Banner tone="info" icon="history">
                        Showing the {docs.length.toLocaleString()} most recent of {capped.toLocaleString()}
                        {' '}{DOC_LABEL[tab].toLowerCase()}. The figures below cover what is shown.
                    </Banner>
                </div>
            )}

            <DocList
                docType={tab}
                docs={docs}
                loading={loading}
                storeSettings={settings}
                canBrand={canBrand}
                logoUrl={logoUrl}
                uploadingLogo={uploadingLogo}
                onUploadLogo={uploadLogo}
                onOpen={openDocument}
                onNew={() => { setSelected(null); setEditing({ docType: tab } as SalesDocument); }}
            />

            {selected && !editing && (
                <DocDetail
                    doc={selected}
                    storeSettings={settings}
                    busy={busy}
                    canDelete={canDelete}
                    onClose={() => setSelected(null)}
                    onEdit={() => setEditing(selected)}
                    onStatus={status => changeStatus(selected, status)}
                    onConvertToInvoice={() => convertToInvoice(selected)}
                    onConvertToSale={() => convertToSale(selected)}
                    onDuplicate={() => {
                        // The copy opens in the editor as an unsaved draft, so
                        // nothing is written until the shop has had a look at
                        // it — a duplicate is nearly always about to be changed.
                        setEditing(asDuplicate(selected, toDateInputValue(new Date())));
                        setSelected(null);
                    }}
                    onDelete={() => removeDocument(selected)}
                />
            )}

            {editing && (
                <DocEditor
                    initial={editing}
                    docType={editing.docType || tab}
                    customers={customers}
                    products={products}
                    storeSettings={settings}
                    onCancel={() => setEditing(null)}
                    onSaved={async saved => {
                        setEditing(null);
                        setTab(saved.docType);
                        await load(saved.docType);
                        await openDocument(saved.id);
                        showToast(`${saved.number} saved.`, 'success');
                    }}
                    onError={setError}
                />
            )}
        </AppShell>
    );
};

export default SalesDocsApp;
