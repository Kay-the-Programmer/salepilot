import React, { useState } from 'react';
import { Banner, Figures, Fold } from '../standalone/AppKit';
import { useToast } from '../../contexts/ToastContext';
import { retryZraRejected, setZraEnabled, setZraRates, zraErrorMessage, type ZraSetup } from '../../services/zra';

interface Props {
    setup: ZraSetup;
    onReload: () => Promise<void> | void;
    onRewire: () => void;
    onOpenProducts: () => void;
}

const when = (iso: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

/** Once connected: is it working, and what needs a person. */
export const ZraStatus: React.FC<Props> = ({ setup, onReload, onRewire, onOpenProducts }) => {
    const { showToast } = useToast();
    const [toggling, setToggling] = useState(false);
    const [retrying, setRetrying] = useState(false);
    const [ratesOpen, setRatesOpen] = useState(false);
    const [rates, setRates] = useState<Record<string, string>>(
        () => Object.fromEntries(Object.entries(setup.rates).map(([k, v]) => [k, String(v)])),
    );
    const [savingRates, setSavingRates] = useState(false);

    const q = setup.queue;
    const waiting = q.pending + q.claimed;
    // Ten tries over is a VSDC that is not answering, not a slow afternoon.
    const stuck = waiting > 0 && q.worstAttempts >= 10;

    const toggle = async () => {
        setToggling(true);
        try {
            const res = await setZraEnabled(!setup.enabled);
            showToast(res.enabled ? 'Sales will be sent to ZRA.' : 'Sending to ZRA is paused.', 'success');
            await onReload();
        } catch (err) {
            showToast(zraErrorMessage(err, 'Could not change that.'), 'error');
        } finally {
            setToggling(false);
        }
    };

    const retry = async () => {
        setRetrying(true);
        try {
            const res = await retryZraRejected();
            showToast(res.message, res.held ? 'warning' : 'success');
            await onReload();
        } catch (err) {
            showToast(zraErrorMessage(err, 'Could not send them again.'), 'error');
        } finally {
            setRetrying(false);
        }
    };

    const saveRates = async () => {
        setSavingRates(true);
        try {
            const res = await setZraRates(Object.fromEntries(Object.entries(rates).map(([k, v]) => [k, Number(v)])));
            setRates(Object.fromEntries(Object.entries(res.rates).map(([k, v]) => [k, String(v)])));
            showToast('Tax rates saved.', 'success');
            await onReload();
        } catch (err) {
            showToast(zraErrorMessage(err, 'Could not save the rates.'), 'error');
        } finally {
            setSavingRates(false);
        }
    };

    return (
        <div className="ak-stack">
            <header className="ak-head">
                <div className="ak-head__text">
                    <h1 className="ak-head__title">ZRA Smart Invoice</h1>
                    <p className="ak-head__sub">
                        {setup.taxpayerName
                            ? `Connected as ${setup.taxpayerName}${setup.branchName ? ` — ${setup.branchName}` : ''}`
                            : 'Connected to ZRA'}
                    </p>
                </div>
                <div className="ak-head__actions">
                    <button type="button" className="ak-btn ak-btn-ghost" onClick={onRewire}>Change connection</button>
                </div>
            </header>

            {!setup.enabled && (
                <Banner tone="bad" icon="pause_circle">Sending to ZRA is paused. Sales are not being fiscalised.</Banner>
            )}
            {stuck && (
                <Banner tone="bad" icon="wifi_off">
                    Sales are waiting and the VSDC has not answered after {q.worstAttempts} tries. Check the VSDC is running on the till computer and the SalePilot Windows till is open.
                </Banner>
            )}
            {setup.unclassified.total > 0 && (
                <Banner tone="info" icon="qr_code">
                    {setup.unclassified.total} product{setup.unclassified.total === 1 ? '' : 's'} {setup.unclassified.total === 1 ? 'has' : 'have'} no ZRA item code, so {setup.unclassified.total === 1 ? 'its' : 'their'} sales cannot be filed.{' '}
                    <button type="button" className="ak-btn ak-btn-ghost ak-btn-sm" onClick={onOpenProducts}>Add codes</button>
                </Banner>
            )}

            <Figures items={[
                { label: 'Filed', value: q.filed, note: 'accepted by ZRA', tone: 'good' },
                { label: 'Waiting', value: waiting, note: q.oldestWaiting ? `since ${when(q.oldestWaiting)}` : 'to be sent' },
                { label: 'Refused', value: q.rejected, note: 'need attention', tone: q.rejected ? 'bad' : 'plain' },
            ]} />

            <section className="ak-card ak-card--pad ak-stack">
                <div className="zra-switch">
                    <div>
                        <div style={{ fontWeight: 700 }}>Send sales to ZRA</div>
                        <div className="ak-note">Turn off only if ZRA tells you to stop, or while you change device.</div>
                    </div>
                    <button
                        type="button"
                        role="switch"
                        className="zra-toggle"
                        aria-checked={setup.enabled}
                        aria-label="Send sales to ZRA"
                        onClick={toggle}
                        disabled={toggling}
                    />
                </div>
                <dl className="zra-kv">
                    <dt>TPIN</dt><dd>{setup.tpin}</dd>
                    <dt>Branch</dt><dd>{setup.bhfId}{setup.branchName ? ` — ${setup.branchName}` : ''}</dd>
                    <dt>Device serial</dt><dd>{setup.dvcSrlNoMasked || '—'}</dd>
                    <dt>VSDC address</dt><dd>{setup.vsdcUrl}</dd>
                    <dt>Connected</dt><dd>{when(setup.initializedAt)}</dd>
                </dl>
            </section>

            {setup.rejected.length > 0 && (
                <section className="ak-card">
                    <div className="ak-card--pad" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        <div className="ak-grow">
                            <div style={{ fontWeight: 700 }}>Refused by ZRA</div>
                            <div className="ak-note">Fix the reason shown (often a missing product code), then send them again.</div>
                        </div>
                        <button type="button" className="ak-btn" onClick={retry} disabled={retrying}>
                            {retrying ? 'Sending…' : 'Send them again'}
                        </button>
                    </div>
                    <div className="ak-rows">
                        {setup.rejected.map(r => (
                            <div key={r.id} className="ak-row">
                                <span className="ak-row__main">
                                    <span className="ak-row__name">{r.kind === 'sale' ? 'Sale' : r.kind} {r.saleId}</span>
                                    <span className="ak-row__meta" style={{ display: 'block' }}>{r.reason || 'No reason given'} · {when(r.at)}</span>
                                </span>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            <Fold title="Tax rates (advanced)" open={ratesOpen} onToggle={() => setRatesOpen(o => !o)}>
                <div className="ak-stack">
                    <p className="ak-note">The percentage ZRA applies to each tax type. Only change these if the law changes or ZRA tells you to.</p>
                    <div className="zra-rates">
                        {Object.keys(setup.rates).filter(k => k in setup.taxTypes).map(k => (
                            <label key={k} className="ak-field">
                                <span>{k} — {setup.taxTypes[k]}</span>
                                <input
                                    className="ak-input ak-input--num"
                                    inputMode="decimal"
                                    value={rates[k] ?? ''}
                                    onChange={e => setRates(r => ({ ...r, [k]: e.target.value.replace(/[^0-9.]/g, '') }))}
                                />
                            </label>
                        ))}
                    </div>
                    <div><button type="button" className="ak-btn" onClick={saveRates} disabled={savingRates}>{savingRates ? 'Saving…' : 'Save rates'}</button></div>
                </div>
            </Fold>
        </div>
    );
};

export default ZraStatus;
