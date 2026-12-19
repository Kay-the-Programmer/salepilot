import PosIcon from '@/components/sales/PosIcon';
import { ProductCard } from '@/components/sales/ProductCard';
import type { Till } from '@/components/sales/till/useTill';

/** The products to tap, by menu section in a restaurant or bar. */
export const TillCatalogue = ({ till }: { till: Till }) => {
    const {
        products, isLoading, storeSettings, navigate, cart, searchTerm, activeCategory, setActiveCategory,
        hospitality, setShowLowStockAlert, setLowStockProduct, addToCart, menuSections, filteredProducts,
        visibleProducts, hiddenProductCount,
    } = till;

    return (
        <main className="sale__browse">
                        {/* Menu sections, in the order the owner arranged them.
                            A restaurant till is navigated by section, not by
                            typing a dish name. A shop has no sections and this
                            strip never renders. */}
                        {hospitality && menuSections.length > 0 && (
                            <div className="sale__sections" role="tablist" aria-label="Menu sections">
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={activeCategory === 'All Items'}
                                    className={`sale__section${activeCategory === 'All Items' ? ' sale__section--active' : ''}`}
                                    onClick={() => setActiveCategory('All Items')}
                                >
                                    All
                                </button>
                                {menuSections.map(c => (
                                    <button
                                        key={c.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={activeCategory === c.name}
                                        className={`sale__section${activeCategory === c.name ? ' sale__section--active' : ''}`}
                                        onClick={() => setActiveCategory(c.name)}
                                    >
                                        {c.name}
                                    </button>
                                ))}
                            </div>
                        )}
                        <div className="sale__grid" id="pos-product-list" role="region" aria-label="Product catalog">
                            {isLoading ? (
                                Array.from({ length: 10 }).map((_, i) => (
                                    <div key={i} className="prodcard" style={{ height: 210, opacity: 0.4, pointerEvents: 'none' }} />
                                ))
                            ) : filteredProducts.length === 0 ? (
                                products.length === 0 && !searchTerm ? (
                                    /* First run: nothing to sell yet — guide, don't dead-end. */
                                    <div className="sale__empty">
                                        <PosIcon name="inventory_2" size={40} />
                                        <p style={{ fontWeight: 700 }}>Add products to start selling</p>
                                        <p style={{ marginTop: 4 }}>Your catalog is empty. Add your first product and it will appear here, ready to ring up.</p>
                                        <button
                                            type="button"
                                            className="v2-btn v2-btn--primary"
                                            style={{ marginTop: 16, minHeight: 48 }}
                                            onClick={() => navigate('/inv/items')}
                                        >
                                            <PosIcon name="add" size={20} /> Add your first product
                                        </button>
                                    </div>
                                ) : (
                                    <div className="sale__empty">
                                        <PosIcon name="search_off" size={40} />
                                        <p>
                                            {searchTerm
                                                ? `No products match “${searchTerm}”.`
                                                : 'No active products in this category yet.'}
                                        </p>
                                    </div>
                                )
                            ) : (
                                visibleProducts.map(product => {
                                    const cartItem = cart.find(item => item.productId === product.id);
                                    return (
                                        <ProductCard
                                            key={product.id}
                                            product={product}
                                            cartItem={cartItem}
                                            storeSettings={storeSettings}
                                            addToCart={addToCart}
                                            onLowStockAlert={(p) => {
                                                setLowStockProduct(p);
                                                setShowLowStockAlert(true);
                                            }}
                                            menuStyle={hospitality}
                                        />
                                    );
                                })
                            )}
                        </div>
                        {hiddenProductCount > 0 && (
                            <p className="sale__gridmore" role="status">
                                Showing the first {visibleProducts.length} of {filteredProducts.length} products.
                                {' '}Keep typing, or scan a barcode, to find the rest.
                            </p>
                        )}
                    </main>
    );
};
