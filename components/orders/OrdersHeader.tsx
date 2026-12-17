import React from 'react';
import Header from '../Header';
import { HiMagnifyingGlass } from 'react-icons/hi2';

interface OrdersHeaderProps {
    searchTerm: string;
    setSearchTerm: (term: string) => void;
    filterStatus: string;
    setFilterStatus: (status: string) => void;
    /** Inside the till's Orders screen: no title or app bar of its own,
     *  one compact toolbar at every size (the tab above already names it). */
    embedded?: boolean;
}

/** One status list for every size (the desktop bar had lost "Accepted"). */
export const ORDER_STATUSES = ['all', 'pending', 'accepted', 'fulfilled', 'shipped', 'cancelled'] as const;
const statusLabel = (s: string) => s === 'all' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1).replace('_', ' ');

const OrdersHeader: React.FC<OrdersHeaderProps> = ({
    searchTerm,
    setSearchTerm,
    filterStatus,
    setFilterStatus,
    embedded = false,
}) => {
    if (embedded) {
        return (
            <div className="flex flex-col md:flex-row md:items-center gap-3 px-4 md:px-6 py-3 border-b border-brand-border bg-background">
                <div className="relative w-full md:w-72 shrink-0">
                    <input
                        type="search"
                        placeholder="Search online orders…"
                        aria-label="Search online orders"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full h-11 pl-10 pr-3 bg-surface border border-brand-border rounded-lg text-sm font-medium text-brand-text placeholder-brand-text-muted focus:outline-none focus:border-sp-orange focus:ring-2 focus:ring-sp-orange/30"
                    />
                    <HiMagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-brand-text-muted" />
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0" role="group" aria-label="Filter by status">
                    {ORDER_STATUSES.map(status => (
                        <button
                            key={status}
                            type="button"
                            onClick={() => setFilterStatus(status)}
                            aria-pressed={filterStatus === status}
                            className={`shrink-0 px-3.5 h-9 rounded-lg text-sm font-semibold whitespace-nowrap transition ${filterStatus === status
                                ? 'bg-sp-navy text-white'
                                : 'bg-surface text-brand-text-muted border border-brand-border hover:text-brand-text'}`}
                        >
                            {statusLabel(status)}
                        </button>
                    ))}
                </div>
            </div>
        );
    }
    return (
        <>
            {/* Desktop Header — Velocity structural bar. headline-md title, navy
                segmented control for status, 48px-tall search with orange focus. */}
            <div className="hidden md:flex items-center justify-between gap-6 px-6 py-4 bg-background sticky top-0 z-30 transition-colors border-b border-brand-border">
                <div className="flex w-full justify-between items-center gap-6">
                    <h1 className="text-2xl font-bold text-brand-text tracking-tight shrink-0">Online Orders</h1>

                    {/* Status segmented control — soft (rounded-lg) container, navy active */}
                    <div className="flex bg-surface-variant border border-brand-border p-1 rounded-xl shrink-0">
                        {ORDER_STATUSES.map((status) => {
                            const isActive = filterStatus === status;
                            const label = statusLabel(status);
                            return (
                                <button
                                    key={status}
                                    onClick={() => setFilterStatus(status)}
                                    className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${isActive
                                        ? 'bg-sp-navy text-white shadow-sm'
                                        : 'text-brand-text-muted hover:text-brand-text hover:bg-surface'
                                        }`}
                                >
                                    {label}
                                </button>
                            );
                        })}
                    </div>

                    {/* Search — DESIGN.md input: tall touch target, 2px orange focus ring */}
                    <div className="hidden md:flex items-center gap-4">
                        <div className="relative w-64 shrink-0">
                            <input
                                type="text"
                                placeholder="Search orders..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full h-12 pl-11 pr-4 bg-surface border border-brand-border rounded-lg text-sm font-medium text-brand-text placeholder-brand-text-muted focus:outline-none focus:border-sp-orange focus:ring-2 focus:ring-sp-orange/30 transition-all shadow-sm"
                            />
                            <HiMagnifyingGlass className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-brand-text-muted" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Mobile Header */}
            <Header
                title="Online Orders"
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                className="md:hidden"
            />
        </>
    );
};

export default OrdersHeader;
