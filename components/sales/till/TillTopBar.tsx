import AppSwitcher from '@/components/standalone/AppSwitcher';
import Logo from '@/assets/logo.png';
import { SubNav } from '@/components/standalone/SubNav';
import SyncStatusPill from '@/components/sales/SyncStatusPill';
import PosIcon from '@/components/sales/PosIcon';
import type { Till } from '@/components/sales/till/useTill';

/** The till's places, its tools menu and the product search. */
export const TillTopBar = ({ till }: { till: Till }) => {
    const {
        user, onLogout, searchTerm, setSearchTerm, heldSales, setShowReceiptModal, setShowPrinterSettings,
        setShowScannerSettings, setShowReceiptSetup, setShowCashDrawer, setShowSwitchCashier, tillOpen,
        setTillStartOfDay, lastSale, posView, posMenuOpen, setPosMenuOpen, searchInputRef, setShowHeldPanel,
        setRunTour, setIsCamScannerOpen, isExternalScannerActive, searchPick, onSearchKeyDown, viewItems,
        goView,
    } = till;

    return (
        <header className="sale__topbar">
                <AppSwitcher user={user} currentRoute="pos" triggerClassName="sale__menu" />
                <div className="sale__brand">
                    <img src={Logo} alt="SalePilot" className="sale__brand-logo" />
                    <h1 className="sale__title sr-only">{posView === 'history' ? 'Sales History' : 'Till'}</h1>
                </div>

                <div className="sale__views">
                    <SubNav items={viewItems} value={posView} onChange={goView} ariaLabel="Till sections" sticky={false} className="sp-subnav--flush" />
                </div>

                <div className="sale__topactions">
                    <SyncStatusPill />

                    {posView === 'sell' && tillOpen === false && (
                        <button
                            type="button"
                            className="sale__scanbadge"
                            style={{ cursor: 'pointer', border: 'none', background: 'var(--v2-color-accent-soft, #ffdbc9)', color: '#7a2e00' }}
                            onClick={() => { setTillStartOfDay(false); setShowCashDrawer(true); }}
                            title="Sales made now won't appear in the end-of-day cash report"
                        >
                            <PosIcon name="point_of_sale" size={16} /> Till closed · Open
                        </button>
                    )}

                    {isExternalScannerActive && (
                        <span className="sale__scanbadge" title="External barcode scanner is active">
                            <span className="sale__scanbadge-dot" />
                            Scanner Active
                        </span>
                    )}

                    {/* Parked sales, visible at a glance instead of only as a menu badge. */}
                    {heldSales.length > 0 && (
                        <button type="button" className="sale__heldchip" onClick={() => setShowHeldPanel(true)} aria-label={`Held sales: ${heldSales.length}`}>
                            <PosIcon name="history" size={18} />
                            <span className="sale__heldchip-label">Held</span>
                            <span className="sale__heldchip-count">{heldSales.length}</span>
                        </button>
                    )}

                    {/* Tools menu — the places are tabs now; this holds the rest. */}
                    <div className="sale__menuwrap">
                        <button
                            type="button"
                            id="pos-menu-btn"
                            className="sale__iconbtn sale__menubtn"
                            aria-label="Open till tools menu"
                            aria-haspopup="menu"
                            aria-expanded={posMenuOpen}
                            onClick={() => setPosMenuOpen(v => !v)}
                        >
                            <PosIcon name="menu" size={22} />
                        </button>
                        {posMenuOpen && (
                            <>
                                <div className="sale__menu-backdrop" onClick={() => setPosMenuOpen(false)} />
                                <div className="sale__menu-pop" role="menu">
                                    {/* Two jobs, two groups: what you do during a sale, and the
                                        one-off setup of this till. */}
                                    <div className="sale__menu-heading">This sale</div>
                                    {([
                                        { icon: 'history', label: 'Held sales', count: heldSales.length, run: () => setShowHeldPanel(true) },
                                        // The way back to a receipt when the till prints silently.
                                        ...(lastSale ? [{ icon: 'receipt_long', label: 'Last receipt', run: () => setShowReceiptModal(true) }] : []),
                                        { icon: 'point_of_sale', label: 'Cash drawer', run: () => setShowCashDrawer(true) },
                                        { icon: 'switch_account', label: 'Switch cashier', run: () => setShowSwitchCashier(true) },
                                    ] as { icon: string; label: string; count?: number; run: () => void }[]).map(it => (
                                        <button key={it.label} type="button" role="menuitem" className="sale__menu-item"
                                            onClick={() => { it.run(); setPosMenuOpen(false); }}>
                                            <PosIcon name={it.icon} size={20} />
                                            {it.label}
                                            {!!it.count && <span className="sale__menu-count">{it.count}</span>}
                                        </button>
                                    ))}
                                    <div className="sale__menu-sep" />
                                    <div className="sale__menu-heading">Set up this till</div>
                                    {([
                                        { icon: 'receipt', label: 'Receipt details', run: () => setShowReceiptSetup(true) },
                                        { icon: 'print', label: 'Receipt printer', run: () => setShowPrinterSettings(true) },
                                        { icon: 'barcode_scanner', label: 'Barcode scanner', run: () => setShowScannerSettings(true) },
                                        { icon: 'help', label: 'Till tour', run: () => setRunTour(true) },
                                    ]).map(it => (
                                        <button key={it.label} type="button" role="menuitem" className="sale__menu-item"
                                            onClick={() => { it.run(); setPosMenuOpen(false); }}>
                                            <PosIcon name={it.icon} size={20} />
                                            {it.label}
                                        </button>
                                    ))}
                                    <div className="sale__menu-sep" />

                                    {onLogout && (
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="sale__menu-item"
                                            onClick={() => { onLogout(); setPosMenuOpen(false); }}
                                        >
                                            <PosIcon name="logout" size={20} />
                                            Logout
                                        </button>
                                    )}
                                </div>
                            </>
                        )}
                    </div>

                </div>

                {posView === 'sell' && (
                    <div className="sale__search">
                        <PosIcon name="search" size={20} className="sale__search-icon" />
                        <input
                            ref={searchInputRef}
                            id="pos-search"
                            type="text"
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            onKeyDown={onSearchKeyDown}
                            placeholder="Search products or scan barcode"
                            aria-label="Search products"
                            aria-describedby={searchPick ? 'pos-search-hint' : undefined}
                            enterKeyHint="go"
                            autoComplete="off"
                        />
                        {/* Says what Enter will do before you press it. */}
                        {searchPick && (
                            <span id="pos-search-hint" className="sale__search-hint" aria-live="polite">
                                <kbd>↵</kbd> add {searchPick.name}
                            </span>
                        )}
                        <div className="sale__search-actions">
                            {searchTerm && (
                                <button
                                    type="button"
                                    className="sale__search-clear"
                                    aria-label="Clear search"
                                    onClick={() => { setSearchTerm(''); searchInputRef.current?.focus(); }}
                                >
                                    <PosIcon name="close" size={16} />
                                </button>
                            )}
                            <button
                                type="button"
                                className="sale__search-scan"
                                aria-label="Scan barcode"
                                onClick={() => setIsCamScannerOpen(true)}
                            >
                                <PosIcon name="barcode_scanner" size={20} />
                            </button>
                        </div>
                    </div>
                )}
            </header>
    );
};
