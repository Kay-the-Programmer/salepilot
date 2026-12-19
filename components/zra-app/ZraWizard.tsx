import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Banner, Field } from '../standalone/AppKit';
import { useToast } from '../../contexts/ToastContext';
import {
    beginZraInit, checkBranch, checkSerial, checkTpin, checkVsdcUrl, completeZraInit,
    initViaBrowser, normaliseBranch, normaliseVsdcUrl, parsePastedReply, powershellInitCommand,
    probeVsdc, zraErrorMessage, zraProblems, type ZraInitPost, type ZraSetup,
} from '../../services/zra';
import ZraProducts from './ZraProducts';

type StepId = 'register' | 'install' | 'details' | 'connect' | 'products' | 'live';

const STEPS: { id: StepId; label: string }[] = [
    { id: 'register', label: 'Register with ZRA' },
    { id: 'install', label: 'Install the VSDC' },
    { id: 'details', label: 'Your ZRA details' },
    { id: 'connect', label: 'Connect' },
    { id: 'products', label: 'Product codes' },
    { id: 'live', label: 'Go live' },
];

const idx = (s: StepId) => STEPS.findIndex(x => x.id === s);

const stepKeyFor = (storeId: string) => `sp.zra.step.${storeId}`;

/** The step an owner reached, kept per shop so a reload (or a few days' wait for ZRA) resumes it. */
export const readSavedStep = (storeId: string): StepId | null => {
    try {
        const v = localStorage.getItem(stepKeyFor(storeId)) as StepId | null;
        return v && idx(v) >= 0 ? v : null;
    } catch {
        return null;
    }
};

/** True when the owner left the wizard part-way through its after-connect steps. */
export const wizardInProgressAfterConnect = (storeId: string): boolean => {
    const s = readSavedStep(storeId);
    return !!s && idx(s) >= idx('products');
};

interface Props {
    storeId: string;
    setup: ZraSetup;
    /** Re-entering from the status screen to change device or branch. */
    rewiring: boolean;
    onReload: () => Promise<void> | void;
    onFinished: () => void;
    onCancel?: () => void;
}

/**
 * The self-service setup.
 *
 * ZRA's approval takes days, so the owner will leave half-way and come back:
 * the step they reached is remembered per shop, and every step can be
 * revisited. The steps that are ZRA's own are told in ZRA's words; the steps
 * that are ours either work or say, in one sentence, what to fix.
 */
export const ZraWizard: React.FC<Props> = ({ storeId, setup, rewiring, onReload, onFinished, onCancel }) => {
    const { showToast } = useToast();
    const stepKey = stepKeyFor(storeId);
    const [step, setStepState] = useState<StepId>(() => {
        if (rewiring) return 'details';
        const saved = readSavedStep(storeId);
        // Steps after Connect only make sense once connected, and vice versa.
        if (setup.configured) return saved && idx(saved) >= idx('products') ? saved : 'products';
        return saved && idx(saved) < idx('products') ? saved : 'register';
    });
    // The furthest step reached, so the stepper lets you go back but not skip ahead.
    const [reached, setReached] = useState(() => Math.max(idx(step), setup.configured ? idx('live') : 0));

    const setStep = (s: StepId) => {
        setStepState(s);
        setReached(r => Math.max(r, idx(s)));
        try { if (!rewiring) localStorage.setItem(stepKey, s); } catch { /* private mode */ }
        window.scrollTo?.({ top: 0, behavior: 'smooth' });
    };

    /* ── form state ── */
    const [vsdcUrl, setVsdcUrl] = useState(setup.vsdcUrl || setup.exampleVsdcUrl);
    const [tpin, setTpin] = useState(setup.tpin);
    const [bhfId, setBhfId] = useState(setup.bhfId || '000');
    const [serial, setSerial] = useState('');
    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const haveSavedSerial = Boolean(setup.dvcSrlNoMasked);

    const errs = {
        tpin: checkTpin(tpin),
        bhfId: checkBranch(bhfId),
        serial: checkSerial(serial, haveSavedSerial),
        vsdcUrl: checkVsdcUrl(vsdcUrl),
    };

    /* ── VSDC probe ── */
    const [probe, setProbe] = useState<'idle' | 'checking' | 'ok' | 'fail'>('idle');
    const runProbe = async () => {
        setTouched(t => ({ ...t, vsdcUrl: true }));
        if (errs.vsdcUrl) return;
        setProbe('checking');
        setProbe((await probeVsdc(vsdcUrl)) ? 'ok' : 'fail');
    };
    useEffect(() => { setProbe('idle'); }, [vsdcUrl]);

    /* ── connect ── */
    const [busy, setBusy] = useState(false);
    const [problems, setProblems] = useState<string[]>([]);
    const [connectError, setConnectError] = useState<string | null>(null);
    const [manual, setManual] = useState<{ post: ZraInitPost; why: 'unreadable' | 'unreachable' } | null>(null);
    const [pasted, setPasted] = useState('');
    const [connectedMsg, setConnectedMsg] = useState<string | null>(null);

    const finish = async (reply: Parameters<typeof completeZraInit>[0]) => {
        try {
            const done = await completeZraInit(reply);
            setConnectedMsg(done.message);
            setManual(null);
            showToast(done.message, 'success');
            await onReload();
            setStep('products');
        } catch (err) {
            setConnectError(zraErrorMessage(err, 'ZRA did not accept the connection.'));
        }
    };

    const connect = async () => {
        setTouched({ tpin: true, bhfId: true, serial: true, vsdcUrl: true });
        setProblems([]);
        setConnectError(null);
        if (errs.tpin || errs.bhfId || errs.serial || errs.vsdcUrl) {
            setStep('details');
            return;
        }
        setBusy(true);
        try {
            const { post } = await beginZraInit({
                tpin: tpin.trim(),
                bhfId: normaliseBranch(bhfId),
                dvcSrlNo: serial.trim() || setup.dvcSrlNoMasked,
                vsdcUrl: normaliseVsdcUrl(vsdcUrl),
            });
            const direct = await initViaBrowser(post);
            if (direct.kind === 'reply') await finish(direct.reply);
            else setManual({ post, why: direct.kind });
        } catch (err) {
            const list = zraProblems(err);
            if (list.length) setProblems(list);
            else setConnectError(zraErrorMessage(err, 'Could not start the connection.'));
        } finally {
            setBusy(false);
        }
    };

    const finishManual = async () => {
        setConnectError(null);
        const reply = parsePastedReply(pasted);
        if (!reply) {
            setConnectError('That does not look like the VSDC’s answer. Copy everything PowerShell printed, from the first { to the last }.');
            return;
        }
        setBusy(true);
        try { await finish(reply); } finally { setBusy(false); }
    };

    const copy = (text: string) => {
        navigator.clipboard?.writeText(text).then(
            () => showToast('Copied', 'success'),
            () => showToast('Could not copy — select the text and copy it yourself.', 'error'),
        );
    };

    /* ── products step ── */
    const [missing, setMissing] = useState<number>(setup.unclassified.total);
    const [confirmSkip, setConfirmSkip] = useState(false);

    const portalSteps = setup.portal.steps;
    const stepper = useMemo(() => STEPS, []);

    // On a phone the step row scrolls sideways; keep the current step in view.
    const stepsRef = useRef<HTMLOListElement>(null);
    useEffect(() => {
        const on = stepsRef.current?.querySelector<HTMLElement>('.zra-step.is-on');
        on?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    }, [step]);

    return (
        <>
            <header className="ak-head">
                <div className="ak-head__text">
                    <h1 className="ak-head__title">{rewiring ? 'Change your ZRA connection' : 'Set up ZRA Smart Invoice'}</h1>
                    <p className="ak-head__sub">
                        Every sale is sent to ZRA automatically and the receipt carries ZRA’s number.
                        It takes about 15 minutes once ZRA has approved you.
                    </p>
                </div>
                {onCancel && (
                    <div className="ak-head__actions">
                        <button type="button" className="ak-btn ak-btn-ghost" onClick={onCancel}>Cancel</button>
                    </div>
                )}
            </header>

            <ol className="zra-steps" aria-label="Setup steps" ref={stepsRef}>
                {stepper.map((s, i) => (
                    <li key={s.id} style={{ display: 'contents' }}>
                        <button
                            type="button"
                            className={`zra-step${step === s.id ? ' is-on' : ''}${i < reached && step !== s.id ? ' is-done' : ''}`}
                            aria-current={step === s.id ? 'step' : undefined}
                            disabled={i > reached}
                            onClick={() => setStep(s.id)}
                        >
                            <span className="zra-step__num">{i < reached && step !== s.id ? '✓' : i + 1}</span>
                            <span className="zra-step__label">{s.label}</span>
                        </button>
                    </li>
                ))}
            </ol>

            {/* ───────────── 1. register ───────────── */}
            {step === 'register' && (
                <section className="ak-card ak-card--pad ak-stack">
                    <div>
                        <h2 className="ak-head__title" style={{ fontSize: 'var(--fs-lg)' }}>First, ZRA has to approve your shop</h2>
                        <p className="ak-note">This part happens on ZRA’s website, not in SalePilot. Approval usually takes a few days — you can close this page and come back; we remember where you got to.</p>
                    </div>
                    <ol className="zra-list">
                        {portalSteps.slice(0, 3).map((t, i) => (
                            <li key={i}><span className="zra-list__n">{i + 1}</span><span>{t}</span></li>
                        ))}
                    </ol>
                    <div className="ak-wrap">
                        <a className="ak-btn" href={setup.portal.signUp} target="_blank" rel="noopener noreferrer">Open the ZRA Taxpayer Portal</a>
                        <a className="ak-btn ak-btn-ghost" href={setup.portal.sandbox} target="_blank" rel="noopener noreferrer">Practice portal (sandbox)</a>
                    </div>
                    <Banner tone="info" icon="info">You will need your TPIN and the signed Commitment Form. The form is on the portal under Apply.</Banner>
                    <div className="zra-foot">
                        <span className="ak-note">Already approved? Carry on.</span>
                        <button type="button" className="ak-btn" onClick={() => setStep('install')}>I have ZRA’s approval SMS</button>
                    </div>
                </section>
            )}

            {/* ───────────── 2. install ───────────── */}
            {step === 'install' && (
                <section className="ak-card ak-card--pad ak-stack">
                    <div>
                        <h2 className="ak-head__title" style={{ fontSize: 'var(--fs-lg)' }}>Install ZRA’s VSDC on your till computer</h2>
                        <p className="ak-note">The VSDC is ZRA’s small program that signs each sale. It has to run on the Windows computer where you use the SalePilot till.</p>
                    </div>
                    <ol className="zra-list">
                        <li><span className="zra-list__n">1</span><span>{portalSteps[3] ?? 'Open Device Management from the profile icon and install the VSDC on this till.'}</span></li>
                        <li><span className="zra-list__n">2</span><span>Start the VSDC and leave it running. It must be running whenever you sell.</span></li>
                        <li><span className="zra-list__n">3</span><span>Open <strong>this page on that same computer</strong>, then press Check below.</span></li>
                    </ol>

                    <Field
                        label="VSDC address"
                        hint="Leave this as it is unless whoever installed the VSDC gave you a different address."
                    >
                        <input
                            className={`ak-input${touched.vsdcUrl && errs.vsdcUrl ? ' is-bad' : ''}`}
                            value={vsdcUrl}
                            onChange={e => setVsdcUrl(e.target.value)}
                            onBlur={() => setTouched(t => ({ ...t, vsdcUrl: true }))}
                            inputMode="url"
                            autoComplete="off"
                            spellCheck={false}
                        />
                        {touched.vsdcUrl && errs.vsdcUrl && <span className="zra-err">{errs.vsdcUrl}</span>}
                    </Field>

                    <div className="ak-wrap">
                        <button type="button" className="ak-btn ak-btn-ghost" onClick={runProbe} disabled={probe === 'checking'}>
                            {probe === 'checking' ? 'Checking…' : 'Check the VSDC is running'}
                        </button>
                    </div>
                    {probe === 'ok' && <Banner tone="good" icon="check_circle">The VSDC is answering on this computer.</Banner>}
                    {probe === 'fail' && (
                        <Banner tone="bad" icon="error">
                            Nothing answered at that address from this computer. Check the VSDC is started, and that you opened this page on the computer it is installed on.
                            If your browser asked to allow access to devices on your network, choose Allow and check again.
                        </Banner>
                    )}

                    <div className="zra-foot">
                        <button type="button" className="ak-btn ak-btn-ghost" onClick={() => setStep('register')}>Back</button>
                        <button
                            type="button"
                            className="ak-btn"
                            onClick={() => { setTouched(t => ({ ...t, vsdcUrl: true })); if (!errs.vsdcUrl) setStep('details'); }}
                        >
                            {probe === 'ok' ? 'Next' : 'Next — I’ll check later'}
                        </button>
                    </div>
                </section>
            )}

            {/* ───────────── 3. details ───────────── */}
            {step === 'details' && (
                <section className="ak-card ak-card--pad ak-stack">
                    <div>
                        <h2 className="ak-head__title" style={{ fontSize: 'var(--fs-lg)' }}>Copy three numbers from the ZRA portal</h2>
                        <p className="ak-note">On the Taxpayer Portal, open <strong>Device Management</strong> from the profile icon. The three numbers are listed against your device.</p>
                    </div>

                    <div className="ak-form">
                        <Field label="TPIN" hint={touched.tpin && errs.tpin ? undefined : '10 digits'}>
                            <input
                                className={`ak-input${touched.tpin && errs.tpin ? ' is-bad' : ''}`}
                                value={tpin}
                                onChange={e => setTpin(e.target.value.replace(/\D/g, '').slice(0, 10))}
                                onBlur={() => setTouched(t => ({ ...t, tpin: true }))}
                                inputMode="numeric"
                                autoComplete="off"
                                placeholder="1000000000"
                            />
                            {touched.tpin && errs.tpin && <span className="zra-err">{errs.tpin}</span>}
                        </Field>
                        <Field label="Branch ID" hint={touched.bhfId && errs.bhfId ? undefined : '3 digits — head office is 000'}>
                            <input
                                className={`ak-input${touched.bhfId && errs.bhfId ? ' is-bad' : ''}`}
                                value={bhfId}
                                onChange={e => setBhfId(e.target.value.replace(/\D/g, '').slice(0, 3))}
                                onBlur={() => { setTouched(t => ({ ...t, bhfId: true })); setBhfId(b => normaliseBranch(b)); }}
                                inputMode="numeric"
                                autoComplete="off"
                                placeholder="000"
                            />
                            {touched.bhfId && errs.bhfId && <span className="zra-err">{errs.bhfId}</span>}
                        </Field>
                        <Field
                            label="Device Serial Number"
                            hint={touched.serial && errs.serial ? undefined
                                : haveSavedSerial ? `Saved as ${setup.dvcSrlNoMasked}. Leave empty to keep it.` : 'Exactly as the portal shows it'}
                            wide
                        >
                            <input
                                className={`ak-input${touched.serial && errs.serial ? ' is-bad' : ''}`}
                                value={serial}
                                onChange={e => setSerial(e.target.value)}
                                onBlur={() => setTouched(t => ({ ...t, serial: true }))}
                                autoComplete="off"
                                spellCheck={false}
                                placeholder={haveSavedSerial ? setup.dvcSrlNoMasked : ''}
                            />
                            {touched.serial && errs.serial && <span className="zra-err">{errs.serial}</span>}
                        </Field>
                    </div>

                    {problems.length > 0 && (
                        <Banner tone="bad" icon="error">{problems.join(' ')}</Banner>
                    )}

                    <div className="zra-foot">
                        <button type="button" className="ak-btn ak-btn-ghost" onClick={() => setStep('install')}>Back</button>
                        <button
                            type="button"
                            className="ak-btn"
                            onClick={() => {
                                setTouched(t => ({ ...t, tpin: true, bhfId: true, serial: true }));
                                if (!errs.tpin && !errs.bhfId && !errs.serial) setStep('connect');
                            }}
                        >
                            Next
                        </button>
                    </div>
                </section>
            )}

            {/* ───────────── 4. connect ───────────── */}
            {step === 'connect' && (
                <section className="ak-card ak-card--pad ak-stack">
                    <div>
                        <h2 className="ak-head__title" style={{ fontSize: 'var(--fs-lg)' }}>Connect this till to ZRA</h2>
                        <p className="ak-note">SalePilot asks the VSDC to register your device with ZRA. Do this on the till computer, with the VSDC running.</p>
                    </div>

                    <dl className="zra-kv">
                        <dt>TPIN</dt><dd>{tpin}</dd>
                        <dt>Branch</dt><dd>{normaliseBranch(bhfId)}</dd>
                        <dt>Device serial</dt><dd>{serial ? `••••${serial.trim().slice(-4)}` : setup.dvcSrlNoMasked}</dd>
                        <dt>VSDC</dt><dd>{normaliseVsdcUrl(vsdcUrl)}</dd>
                    </dl>

                    {problems.length > 0 && (
                        <Banner tone="bad" icon="error">
                            {problems.join(' ')}{' '}
                            <button type="button" className="ak-btn ak-btn-ghost ak-btn-sm" onClick={() => setStep('details')}>Fix the details</button>
                        </Banner>
                    )}
                    {connectError && <Banner tone="bad" icon="error">{connectError}</Banner>}
                    {connectedMsg && <Banner tone="good" icon="check_circle">{connectedMsg}</Banner>}

                    {!manual && (
                        <div className="zra-foot">
                            <button type="button" className="ak-btn ak-btn-ghost" onClick={() => setStep('details')}>Back</button>
                            <button type="button" className="ak-btn" onClick={connect} disabled={busy}>
                                {busy ? 'Connecting…' : 'Connect to ZRA'}
                            </button>
                        </div>
                    )}

                    {manual && (
                        <div className="ak-stack">
                            <Banner tone="info" icon="terminal">
                                {manual.why === 'unreachable'
                                    ? 'This browser could not reach the VSDC. If you are not on the till computer, go to it and do this step there — or run the command below on it.'
                                    : 'The VSDC is running, but it does not let a web browser read its answer. One copy-and-paste finishes the job:'}
                            </Banner>
                            <ol className="zra-list">
                                <li><span className="zra-list__n">1</span><span>On the till computer, press the Windows key, type <strong>PowerShell</strong> and open it.</span></li>
                                <li>
                                    <span className="zra-list__n">2</span>
                                    <span className="ak-grow ak-stack ak-stack--sm">
                                        <span>Paste this command and press Enter:</span>
                                        <code className="zra-code">{powershellInitCommand(manual.post)}</code>
                                        <span><button type="button" className="ak-btn ak-btn-ghost ak-btn-sm" onClick={() => copy(powershellInitCommand(manual.post))}>Copy command</button></span>
                                    </span>
                                </li>
                                <li>
                                    <span className="zra-list__n">3</span>
                                    <span className="ak-grow ak-stack ak-stack--sm">
                                        <span>Copy everything it prints and paste it here:</span>
                                        <textarea
                                            className="ak-input zra-paste"
                                            value={pasted}
                                            onChange={e => setPasted(e.target.value)}
                                            placeholder='{"resultCd":"000","resultMsg":"...","data":{...}}'
                                            spellCheck={false}
                                        />
                                    </span>
                                </li>
                            </ol>
                            <div className="zra-foot">
                                <button type="button" className="ak-btn ak-btn-ghost" onClick={connect} disabled={busy}>Try the browser again</button>
                                <button type="button" className="ak-btn" onClick={finishManual} disabled={busy || !pasted.trim()}>
                                    {busy ? 'Checking…' : 'Finish connecting'}
                                </button>
                            </div>
                        </div>
                    )}
                </section>
            )}

            {/* ───────────── 5. products ───────────── */}
            {step === 'products' && (
                <section className="ak-stack">
                    {connectedMsg && <Banner tone="good" icon="check_circle">{connectedMsg}</Banner>}
                    <div className="ak-card ak-card--pad ak-stack ak-stack--sm">
                        <h2 className="ak-head__title" style={{ fontSize: 'var(--fs-lg)' }}>Give each product its ZRA item code</h2>
                        <p className="ak-note">
                            ZRA needs an item code on every product it sees on a receipt. Products without one cannot be sent to ZRA.
                            Tick products that are alike (all your soft drinks, say), type their code once, and press Set code.
                        </p>
                    </div>
                    <ZraProducts taxTypes={setup.taxTypes} compact onChanged={() => onReload()} onMissingChange={setMissing} />
                    {confirmSkip && missing > 0 && (
                        <Banner tone="bad" icon="warning">
                            {missing} product{missing === 1 ? '' : 's'} still {missing === 1 ? 'has' : 'have'} no code. Sales of {missing === 1 ? 'it' : 'them'} will wait under “Refused” until you add a code (under Product codes) and press “Send them again”.
                        </Banner>
                    )}
                    <div className="zra-foot">
                        <span className="ak-note">{missing === 0 ? 'Every product has a code.' : `${missing} without a code`}</span>
                        <button
                            type="button"
                            className="ak-btn"
                            onClick={() => {
                                if (missing > 0 && !confirmSkip) { setConfirmSkip(true); return; }
                                setStep('live');
                            }}
                        >
                            {missing > 0 && confirmSkip ? 'Continue anyway' : 'Next'}
                        </button>
                    </div>
                </section>
            )}

            {/* ───────────── 6. live ───────────── */}
            {step === 'live' && (
                <section className="ak-card ak-card--pad ak-stack">
                    <div>
                        <h2 className="ak-head__title" style={{ fontSize: 'var(--fs-lg)' }}>You’re connected to ZRA</h2>
                        <p className="ak-note">
                            {setup.taxpayerName
                                ? `ZRA knows this shop as ${setup.taxpayerName}${setup.branchName ? ` — ${setup.branchName}` : ''}.`
                                : 'Your device is registered with ZRA.'}
                        </p>
                    </div>
                    <ol className="zra-list">
                        <li><span className="zra-list__n">1</span><span>Sell from the <strong>SalePilot Windows till</strong> on the computer with the VSDC. It finds ZRA by itself — the light on the till shows it is filing.</span></li>
                        <li><span className="zra-list__n">2</span><span>Keep the VSDC running while you sell. If it is off, sales wait safely and are sent when it comes back.</span></li>
                        <li><span className="zra-list__n">3</span><span>Check this page now and then. Anything ZRA refuses is listed here with the reason.</span></li>
                    </ol>
                    <div className="zra-foot">
                        <span />
                        <button
                            type="button"
                            className="ak-btn"
                            onClick={() => { try { localStorage.removeItem(stepKey); } catch { /* ignore */ } onFinished(); }}
                        >
                            Done
                        </button>
                    </div>
                </section>
            )}
        </>
    );
};

export default ZraWizard;
