import React, { useCallback, useEffect, useState } from 'react';
import { User } from '../../types';
import AppShell, { AppShellNavItem } from '../standalone/AppShell';
import { Banner, SkeletonRows } from '../standalone/AppKit';
import { getZraSetup, zraErrorMessage, type ZraSetup } from '../../services/zra';
import ZraWizard, { wizardInProgressAfterConnect } from './ZraWizard';
import ZraStatus from './ZraStatus';
import ZraProducts from './ZraProducts';
import './zra.css';

export type ZraSection = 'overview' | 'products';

const NAV: AppShellNavItem<ZraSection>[] = [
    { id: 'overview', label: 'Setup & status', icon: 'verified' },
    { id: 'products', label: 'Product codes', icon: 'qr_code' },
];

interface ZraAppProps {
    section: ZraSection;
    user: User;
    onNavigate: (s: ZraSection) => void;
    onExit: () => void;
    onLogout: () => void;
}

/**
 * ZRA Smart Invoice, as an app an owner can set up on their own.
 *
 * Until the till is connected, the first section IS the wizard. After that it
 * is the status screen, with the wizard one button away for a change of
 * device or branch.
 */
export const ZraApp: React.FC<ZraAppProps> = ({ section, user, onNavigate, onExit, onLogout }) => {
    const [setup, setSetup] = useState<ZraSetup | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    // An owner changing device details re-enters the wizard from the status
    // screen; this remembers that they asked to, across a reload of the data.
    const [rewiring, setRewiring] = useState(false);
    // Whether the wizard is on screen. Decided once, from the first load, and
    // then left alone: connecting makes the server say "configured" half-way
    // through, and the owner still has the product-codes and go-live steps to
    // finish. Only Done (or Cancel) closes it.
    const [inWizard, setInWizard] = useState<boolean | null>(null);
    const storeId = user.currentStoreId || 'store';

    const reload = useCallback(async () => {
        setError(null);
        try {
            const next = await getZraSetup();
            setSetup(next);
            setInWizard(w => (w === null ? (!next.configured || wizardInProgressAfterConnect(storeId)) : w));
        } catch (err) {
            setError(zraErrorMessage(err, 'Could not load your ZRA setup.'));
        } finally {
            setLoading(false);
        }
    }, [storeId]);

    useEffect(() => { reload(); }, [reload]);

    let body: React.ReactNode;
    if (loading) body = <SkeletonRows count={6} />;
    else if (error || !setup) {
        body = (
            <Banner tone="bad" icon="error">
                {error || 'Could not load your ZRA setup.'}{' '}
                <button type="button" className="ak-btn ak-btn-ghost ak-btn-sm" onClick={() => { setLoading(true); reload(); }}>Try again</button>
            </Banner>
        );
    } else if (section === 'products') {
        body = <ZraProducts taxTypes={setup.taxTypes} onChanged={reload} />;
    } else if (inWizard || !setup.configured) {
        body = (
            <ZraWizard
                storeId={storeId}
                setup={setup}
                rewiring={rewiring}
                onReload={reload}
                onFinished={() => { setRewiring(false); setInWizard(false); reload(); }}
                onCancel={rewiring ? () => { setRewiring(false); setInWizard(false); } : undefined}
            />
        );
    } else {
        body = <ZraStatus setup={setup} onReload={reload} onRewire={() => { setRewiring(true); setInWizard(true); }} onOpenProducts={() => onNavigate('products')} />;
    }

    return (
        <AppShell
            user={user}
            route="zra"
            navLabel="ZRA Smart Invoice navigation"
            brandLabel="ZRA Smart Invoice"
            nav={NAV}
            active={section}
            onNavigate={onNavigate}
            onExit={onExit}
            onLogout={onLogout}
            assistant={false}
        >
            <div className="ak-page">{body}</div>
        </AppShell>
    );
};

export default ZraApp;
