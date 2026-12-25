import React from 'react';
import { StatCard, StatGrid } from '../ui/StatCard';
import { isCounted } from '../../utils/itemKind';
import { Product, Category, Supplier, StoreSettings, User } from '@/types.ts';
import { formatCurrency } from '@/utils/currency';
import { buildAssetUrl } from '@/services/api';
import ProductDetailHeader from './detail/ProductDetailHeader';
import {
  AdjustmentsHorizontalIcon,
  ArchiveBoxIcon,
  PencilIcon,
  PrinterIcon,
  RestoreIcon,
  ShoppingCartIcon,
  TrashIcon,
} from '@/components/icons';
import { ProductPlaceholderIcon, productImageUrl } from './productImage';
import InlineNumberEdit from './detail/InlineNumberEdit';
import { PastCostNotice } from './FixPastSales';
import { kindOf } from '../../utils/itemKind';
import { thresholdFor } from '../purchase-orders/poModel';
import { ISSUE_ADVICE, type ProductIssue } from '../../utils/productChecks';

const asNumber = (val: any) => {
  const n = typeof val === 'number' ? val : parseFloat(val);
  return Number.isFinite(n) ? n : 0;
};

/* ────────────────────────────────────────────────────────────────────────────
 * Design primitives (Velocity / DESIGN.md): flat tonal cards, 8px radius.
 * Defined at module level so inline editors keep their state across re-renders.
 * ──────────────────────────────────────────────────────────────────────────── */

const CARD = 'bg-surface border border-brand-border rounded-lg';

const DetailRow: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="flex items-baseline justify-between gap-3 py-2 border-b border-brand-border/40">
    <dt className="text-sm text-brand-text-muted shrink-0">{label}</dt>
    <dd className="text-sm font-semibold text-brand-text text-right tabular-nums break-words min-w-0">{value}</dd>
  </div>
);

const Tag: React.FC<{ tone: 'warning' | 'success' | 'neutral'; children: React.ReactNode }> = ({ tone, children }) => {
  const cls =
    tone === 'warning'
      ? 'bg-warning-muted text-warning'
      : tone === 'success'
        ? 'bg-success-muted text-primary'
        : 'bg-surface-variant text-brand-text-muted';
  return <span className={`${cls} px-2.5 py-0.5 rounded-md text-xs font-semibold`}>{children}</span>;
};

/* ── Overflow menu for secondary / destructive actions ─────────────────────── */

type MenuItem = {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  tone?: 'danger';
  dividerBefore?: boolean;
};

const MoreMenu: React.FC<{ items: MenuItem[]; openUp?: boolean }> = ({ items, openUp }) => {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="h-11 md:h-10 px-3 inline-flex items-center gap-1.5 rounded-lg border border-brand-border text-brand-text hover:bg-surface-variant transition-colors text-sm font-semibold"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
        <span className="hidden sm:inline">More</span>
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute right-0 z-30 w-56 py-1 bg-surface border border-brand-border rounded-lg shadow-lg ${openUp ? 'bottom-full mb-2' : 'top-full mt-2'
            }`}
        >
          {items.map(item => (
            <React.Fragment key={item.label}>
              {item.dividerBefore && <div className="my-1 border-t border-brand-border" />}
              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-left transition-colors ${item.tone === 'danger'
                    ? 'text-danger hover:bg-danger/10'
                    : 'text-brand-text hover:bg-surface-variant'
                  }`}
              >
                <span className="w-4 h-4 shrink-0 [&>svg]:w-4 [&>svg]:h-4">{item.icon}</span>
                {item.label}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};

/* ── The one action bar: inline on desktop, pinned to the bottom on mobile ──── */

const ActionBar: React.FC<{
  isLow: boolean;
  menuItems: MenuItem[];
  openUp?: boolean;
  /** Absent for an item with nothing to count (made to order, a room). */
  onAdjustStock?: () => void;
  onEdit: () => void;
  onReorder?: () => void;
}> = ({ isLow, menuItems, openUp, onAdjustStock, onEdit, onReorder }) => (
  <div className="flex items-center gap-2 md:flex-wrap">
    {onAdjustStock && <button
      type="button"
      onClick={onAdjustStock}
      className="flex-1 sm:flex-none h-11 md:h-10 px-4 bg-primary hover:bg-primary/90 text-on-primary active:scale-95 transition-all rounded-lg text-sm font-semibold whitespace-nowrap inline-flex items-center justify-center gap-2"
    >
      <AdjustmentsHorizontalIcon className="w-4 h-4 hidden sm:block" />
      Change stock
    </button>}

    {onReorder && (
      <button
        type="button"
        onClick={onReorder}
        className={`flex-1 sm:flex-none h-11 md:h-10 px-4 rounded-lg text-sm font-semibold whitespace-nowrap inline-flex items-center justify-center gap-2 transition-colors ${isLow
            ? 'bg-sp-orange hover:bg-sp-orange/90 text-white'
            : 'border border-brand-border text-brand-text hover:bg-surface-variant'
          }`}
      >
        <ShoppingCartIcon className="w-4 h-4" />
        Reorder
      </button>
    )}

    <button
      type="button"
      onClick={onEdit}
      className="h-11 md:h-10 px-3 sm:px-4 border border-brand-border text-brand-text hover:bg-surface-variant transition-colors rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2"
      aria-label="Edit product"
    >
      <PencilIcon className="w-4 h-4" />
      <span className="hidden sm:inline">Edit</span>
    </button>

    <MoreMenu items={menuItems} openUp={openUp} />
  </div>
);

/* ── Main view ─────────────────────────────────────────────────────────────── */

const ProductDetailView: React.FC<{
  product: Product;
  category?: Category;
  supplier?: Supplier;
  storeSettings: StoreSettings;
  user: User;
  onEdit: (product: Product) => void;
  onDelete: (product: Product) => void;
  onArchive: (productId: string) => void;
  onPrintLabel: (product: Product) => void;
  onAdjustStock: (product: Product) => void;
  onPersonalUse?: (product: Product) => void;
  /** Saves a single field in place (price, cost, reorder level). Omit to make them read-only. */
  onQuickEdit?: (patch: Partial<Product>) => Promise<void>;
  onChangePrice: (product: Product) => void;
  onChangeCost: (product: Product) => void;
  /** What is wrong with this product, if anything (utils/productChecks). */
  issue?: ProductIssue;
  /** For a product entered twice: the other one. */
  twin?: Product;
  onFixIssue: (issue: ProductIssue) => void;
  onAcceptIssue: (issue: ProductIssue) => void;
  /** Opens the reorder sheet (buy more from a supplier). */
  onReorder?: (product: Product) => void;
  onBack?: () => void;
  /** Shown beside the list: nothing to go back to, and half the width. */
  pane?: boolean;
}> = ({
  product,
  category,
  supplier,
  storeSettings,
  user,
  onEdit,
  onDelete,
  onArchive,
  onPrintLabel,
  onAdjustStock,
  onPersonalUse,
  onQuickEdit,
  onChangePrice,
  onChangeCost,
  issue,
  twin,
  onFixIssue,
  onAcceptIssue,
  onReorder,
  onBack,
  pane = false,
}) => {
    // Superadmin counts as a manager — in Store Mode they act as the store's admin.
    const canManage = user.role === 'admin' || user.role === 'inventory_manager' || user.role === 'superadmin';
    const canQuickEdit = !!onQuickEdit && canManage;
    const isDish = kindOf(product) === 'made_to_order';
    const isIngredient = kindOf(product) === 'ingredient';

    const price = asNumber(product.price);
    const cost = asNumber(product.costPrice);
    const stock = asNumber(product.stock);
    const reorder = thresholdFor(product, storeSettings);
    const kg = product.unitOfMeasure === 'kg';
    const counted = isCounted(product);
    const isLow = counted && stock <= reorder;
    const isActive = product.status === 'active';
    const money = (n: number) => formatCurrency(n, storeSettings);
    const margin = cost > 0 && price > 0 ? Math.round(((price - cost) / price) * 100) : null;

    const imageUrl = React.useMemo(() => {
      const url = productImageUrl(product);
      if (!url) return null;
      if (url.startsWith('data:') || /^https?:\/\//i.test(url)) return url;
      return buildAssetUrl(url);
    }, [product.imageUrls]);
    const [imgError, setImgError] = React.useState(false);
    React.useEffect(() => setImgError(false), [imageUrl]);
    const showImage = imageUrl && !imgError;

    // Secondary + destructive actions live in one predictable place: the "More" menu.
    const menuItems: MenuItem[] = [
      { label: 'Print label', icon: <PrinterIcon />, onClick: () => onPrintLabel(product) },
      ...(onPersonalUse && counted
        ? [{ label: 'Take some for own use', icon: <ShoppingCartIcon />, onClick: () => onPersonalUse(product) }]
        : []),
      {
        label: isActive ? 'Archive product' : 'Restore product',
        icon: isActive ? <ArchiveBoxIcon /> : <RestoreIcon />,
        onClick: () => onArchive(product.id),
      },
      { label: 'Delete product', icon: <TrashIcon />, onClick: () => onDelete(product), tone: 'danger', dividerBefore: true },
    ];

    // Only what is known: a column of dashes tells nobody anything.
    const detailRows = ([
      ['Category', category?.name || 'Uncategorized'],
      ['Supplier', supplier?.name],
      ['Brand', product.brand],
      ['Barcode', product.barcode],
      ['SKU', product.sku],
      ['In a crate', Number(product.unitsPerCarton) > 1 ? String(product.unitsPerCarton) : null],
      ['Price of a crate', Number(product.cartonPrice) > 0 ? money(Number(product.cartonPrice)) : null],
      ['Weight', Number(product.weight) > 0 ? `${product.weight} kg` : null],
      ['Dimensions', product.dimensions],
    ] as Array<[string, React.ReactNode]>).filter(([, value]) => !!value);

    const editable = (label: string, shown: React.ReactNode, onClick: () => void) => (canQuickEdit ? (
      <button type="button" onClick={onClick} aria-label={`${label}: tap to change`} className="inline-flex items-center gap-1.5 text-left rounded-md -mx-1 px-1 min-h-[40px] hover:bg-surface-variant">
        {shown}
        <PencilIcon className="w-3.5 h-3.5 text-brand-text-muted" />
      </button>
    ) : shown);

    const actions = (openUp?: boolean) => (
      <ActionBar
        isLow={isLow}
        menuItems={menuItems}
        openUp={openUp}
        onAdjustStock={counted ? () => onAdjustStock(product) : undefined}
        onEdit={() => onEdit(product)}
        onReorder={onReorder && counted ? () => onReorder(product) : undefined}
      />
    );

    return (
      <div className="flex flex-col md:h-full bg-background md:overflow-hidden relative">
        {!pane && <ProductDetailHeader product={product} onBack={onBack} />}

        <div className="flex-1 md:overflow-y-auto scroll-smooth">
          {/* Phones: room under the content for the pinned action bar. */}
          <div className="max-w-4xl mx-auto p-4 lg:p-6 pb-28 md:pb-8 space-y-4">

            {/* Who it is, and what you can do with it */}
            <div className={`flex flex-col gap-4 ${pane ? '' : 'lg:flex-row lg:items-center'}`}>
              <div className="flex items-center gap-4 min-w-0 flex-1">
                <div className={`${CARD} w-20 h-20 shrink-0 overflow-hidden grid place-items-center bg-surface-variant`}>
                  {showImage
                    ? <img src={imageUrl!} alt="" onError={() => setImgError(true)} className="w-full h-full object-cover" />
                    : <ProductPlaceholderIcon className="w-9 h-9 text-brand-text-muted/40" />}
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg md:text-2xl font-bold text-brand-text break-words leading-tight">{product.name}</h2>
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    {!isActive && <Tag tone="warning">Archived</Tag>}
                    <Tag tone="neutral">{category?.name || 'Uncategorized'}</Tag>
                  </div>
                </div>
              </div>
              {canManage && <div className="hidden md:block shrink-0">{actions()}</div>}
            </div>

            {/* The one thing to put right */}
            {canManage && issue && (
              <section role="status" className={`p-4 rounded-lg border ${issue.id === 'loss' || issue.id === 'extra-zero' ? 'border-danger/30 bg-danger-muted/50' : 'border-warning/40 bg-warning-muted'}`}>
                <p className="text-sm font-bold text-brand-text">{issue.text}</p>
                <p className="mt-0.5 text-sm text-brand-text-muted">{ISSUE_ADVICE[issue.id]}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(issue.fix !== 'open' || twin) && (
                    <button type="button" onClick={() => onFixIssue(issue)} className="min-h-[40px] px-4 rounded-lg bg-primary text-on-primary text-sm font-bold active:scale-95 transition">
                      {issue.fix === 'open' ? 'Keep one of them' : issue.fix === 'cost' ? 'Add the cost' : issue.fix === 'count' ? 'Count it' : issue.id === 'no-price' ? 'Add the price' : 'Fix it'}
                    </button>
                  )}
                  {(issue.id === 'loss' || issue.id === 'extra-zero') && (
                    <button type="button" onClick={() => onChangeCost(product)} className="min-h-[40px] px-4 rounded-lg border border-brand-border bg-surface text-brand-text text-sm font-bold active:scale-95 transition">The cost is wrong</button>
                  )}
                  {issue.dismissKey && (
                    <button type="button" onClick={() => onAcceptIssue(issue)} className="min-h-[40px] px-4 rounded-lg border border-brand-border bg-surface text-brand-text text-sm font-bold active:scale-95 transition">
                      {issue.id === 'duplicate' ? 'They are different' : 'It\u2019s right'}
                    </button>
                  )}
                </div>
              </section>
            )}

            <StatGrid cols={pane ? 2 : 4} label="Key numbers">
              {counted
                ? <StatCard icon="inventory_2" label="In stock" tone={stock <= 0 ? 'danger' : isLow ? 'warn' : 'neutral'}
                    value={<span className="font-bold tabular-nums">{stock.toLocaleString()}{kg && ' kg'}</span>}
                    note={stock <= 0 ? 'You have run out' : isLow ? 'Running low, buy more soon' : undefined} />
                : <StatCard icon="inventory_2" label="In stock" value="—" note="Nothing to count" />}
              {!isIngredient && <StatCard icon="sell" label={kg ? 'You sell 1 kg for' : 'You sell one for'}
                value={editable('Selling price', <span className="font-bold tabular-nums">{price > 0 ? money(price) : 'No price'}</span>, () => onChangePrice(product))} />}
              <StatCard icon="payments" label={isDish ? 'Costs you about' : kg ? 'You pay for 1 kg' : 'You pay for one'} value={isDish ? (
                <InlineNumberEdit
                  label="Plate cost"
                  value={cost}
                  disabled={!canQuickEdit}
                  onSave={(v) => onQuickEdit!({ costPrice: v })}
                  display={<span className="font-bold tabular-nums">{cost > 0 ? money(cost) : 'Not set'}</span>}
                />
              ) : editable('Cost', <span className="font-bold tabular-nums">{cost > 0 ? money(cost) : 'Not set'}</span>, () => onChangeCost(product))} />
              {!isIngredient && <StatCard icon="percent" label={margin !== null && margin < 0 ? 'You lose on each' : 'You make on each'} tone={margin !== null && margin < 0 ? 'danger' : 'neutral'}
                value={<span className="font-bold tabular-nums">{margin !== null ? money(Math.abs(price - cost)) : '—'}</span>} note={margin !== null ? (margin < 0 ? 'Costs more than it sells for' : `${margin}% of the price`) : 'Needs a cost and a price'} />}
            </StatGrid>

            {canQuickEdit && !isDish && <PastCostNotice productId={product.id} cost={cost} storeSettings={storeSettings} />}

            {counted && (
              <section className={`${CARD} px-4 py-3 space-y-2 text-sm text-brand-text`}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>Warn me when I am down to</span>
                  <InlineNumberEdit
                    label="Warn me when I am down to"
                    value={reorder}
                    // The server keeps this as a whole number, kg included.
                    decimals={0}
                    disabled={!canQuickEdit}
                    onSave={(v) => onQuickEdit!({ reorderPoint: v })}
                    display={<strong className="tabular-nums">{reorder}{kg && ' kg'}</strong>}
                  />
                </div>
                {stock > 0 && cost > 0 && (
                  <p className="text-brand-text-muted">
                    What you have cost you <strong className="text-brand-text tabular-nums">{money(cost * stock)}</strong>
                    {!isIngredient && price > 0 && <> and will bring in <strong className="text-brand-text tabular-nums">{money(price * stock)}</strong> if it all sells</>}.
                  </p>
                )}
              </section>
            )}

            <section className={`${CARD} p-4`}>
              <h3 className="text-base font-bold text-brand-text mb-1">Details</h3>
              {product.description && <p className="text-sm text-brand-text-muted leading-relaxed my-2">{product.description}</p>}
              <dl className={`grid grid-cols-1 ${pane ? '' : 'md:grid-cols-2 md:gap-x-8'}`}>
                {detailRows.map(([label, value]) => <DetailRow key={label} label={label} value={value} />)}
              </dl>
            </section>
          </div>
        </div>

        {/* Phones: actions pinned just above the tab bar (sp-formfoot), one thumb-reach away */}
        {canManage && (
          <div className="sp-formfoot md:hidden bg-surface border-t border-brand-border px-3 py-2.5 shadow-[0_-4px_14px_-8px_rgb(0_0_0/0.25)]">
            {actions(true)}
          </div>
        )}
      </div>
    );
  };

export default ProductDetailView;
