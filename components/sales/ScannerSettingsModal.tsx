import React, { useEffect } from 'react';
import BarcodeScannerSection from '../settings/sections/BarcodeScannerSection';
import PosIcon from './PosIcon';

/**
 * Barcode scanner setup, from the till menu next to Receipt printer. A
 * scanner is hardware on this counter, so it is set up where it is used
 * (it used to be a Settings → System section). Same frame as the printer modal.
 */
const ScannerSettingsModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && isOpen) onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Barcode scanner">
            <div className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-xl bg-surface border border-brand-border shadow-xl overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-brand-border">
                    <h2 className="text-base font-bold text-brand-text">Barcode scanner</h2>
                    <button type="button" onClick={onClose} aria-label="Close" className="text-brand-text-muted hover:text-brand-text">
                        <PosIcon name="close" size={20} />
                    </button>
                </div>
                <div className="p-5 overflow-y-auto">
                    <BarcodeScannerSection />
                </div>
            </div>
        </div>
    );
};

export default ScannerSettingsModal;
