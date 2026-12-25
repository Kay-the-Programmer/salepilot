import React from 'react';
import { isCounted } from '../utils/itemKind';
import { Product, Category, StoreSettings } from '../types';
import UnifiedListGrid from './ui/UnifiedListGrid';
import ProductRow, { ProductTableHead } from './inventory/ProductRow';
import type { ProductIssue } from '../utils/productChecks';

interface Props {
  products: Product[];
  categories: Category[];
  onSelectProduct: (product: Product) => void;
  onStockChange: (productId: string, newStock: number) => void;
  /** Opens the stock sheet from the row; omit to hide the + Stock button. */
  onAdjustStock?: (product: Product) => void;
  isLoading: boolean;
  error: string | null;
  storeSettings: StoreSettings;
  userRole: 'admin' | 'staff' | 'inventory_manager';
  viewMode?: 'grid' | 'list';
  selectedProductId?: string | null;
  /** First-run CTA: opens the add-product form from the empty state. */
  onAddProduct?: () => void;
  /** Products ticked for a bulk action. Absent means selection is off. */
  bulkSelectedIds?: Set<string>;
  /** Providing this turns the tick boxes on. */
  onToggleBulkSelect?: (productId: string) => void;
  showProfit?: boolean;
  /** The narrow list beside an open product: name, price and stock only. */
  compact?: boolean;
  /** Given while the list is showing what needs fixing. */
  issues?: ReadonlyMap<string, ProductIssue>;
  onFixIssue?: (issue: ProductIssue) => void;
}

const ProductList: React.FC<Props> = React.memo(({
  products,
  categories,
  onSelectProduct,
  isLoading,
  error,
  storeSettings,
  viewMode = 'grid',
  selectedProductId,
  onAddProduct,
  bulkSelectedIds,
  onToggleBulkSelect,
  onAdjustStock,
  showProfit = false,
  compact = false,
  issues,
  onFixIssue,
}) => {
  // Category is optional, so an unset one reads as "Uncategorized" rather than
  // a bare dash — matching the mobile shell and the reports.
  const getCategoryName = (categoryId?: string) =>
    (categoryId && categories.find(c => c.id === categoryId)?.name) || 'Uncategorized';

  const rowProps = (product: Product, isSelected: boolean) => {
    const issue = issues?.get(product.id);
    return ({
    showProfit,
    issue,
    onFix: issue && onFixIssue ? () => onFixIssue(issue) : undefined,
    product,
    categoryName: getCategoryName(product.categoryId),
    storeSettings,
    onSelect: () => onSelectProduct(product),
    isSelected,
    bulkChecked: bulkSelectedIds?.has(product.id),
    onToggleBulk: onToggleBulkSelect ? () => onToggleBulkSelect(product.id) : undefined,
    // Only a counted item has stock to adjust (utils/itemKind).
    onQuickStock: onAdjustStock && !compact && isCounted(product) ? () => onAdjustStock(product) : undefined,
    });
  };

  const hasRows = !isLoading && !error && products.length > 0;

  // One bordered surface: column labels on wide screens, hairline-divided rows.
  // Grid mode (a tile per product) is kept for callers that ask for it.
  return (
    <div className={hasRows && viewMode === 'list' ? 'bg-surface rounded-xl border border-brand-border overflow-hidden' : ''}>
      {hasRows && viewMode === 'list' && !compact && (
        <ProductTableHead hasBulk={!!onToggleBulkSelect} showProfit={showProfit} />
      )}
      <UnifiedListGrid<Product>
        items={products}
        viewMode={viewMode}
        isLoading={isLoading}
        error={error}
        emptyTitle={onAddProduct ? 'No products yet' : 'Nothing matches'}
        emptyMessage={onAddProduct
          ? 'Add your first product to start tracking stock and selling at the till.'
          : 'No products match this search or filter.'}
        emptyAction={onAddProduct ? { label: 'Add your first product', onClick: onAddProduct } : undefined}
        selectedId={selectedProductId}
        getItemId={(product) => product.id}
        animate={false}
        className="!p-0"
        listClassName="!space-y-0 divide-y divide-brand-border"
        gridColumns={{ minWidth: '260px' }}
        renderGridItem={(product, _i, isSelected) => (
          <div className="bg-surface rounded-xl border border-brand-border overflow-hidden h-full">
            <ProductRow {...rowProps(product, isSelected)} />
          </div>
        )}
        renderListItem={(product, _i, isSelected) => <ProductRow table={!compact} {...rowProps(product, isSelected)} />}
      />
    </div>
  );
});

export default ProductList;
