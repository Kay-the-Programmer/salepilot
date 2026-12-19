import React, { useCallback, useEffect, useState } from 'react';
import '../../../pages/assistant/assistant.css';
import { useToast } from '../../../contexts/ToastContext';
import { getReferrals, ReferralSummary } from '../../../services/referrals';
import { formatMoneyByCode } from '../../../utils/currency';
import { formatDate } from '../../../utils/date';

const card = 'm3-bg-surface-lowest rounded-2xl border m3-border-outline-variant shadow-sm';
const iconButton = 'w-12 h-12 flex items-center justify-center rounded-xl active:scale-95 transition shrink-0';

const ReferralSection: React.FC = () => {
    const { showToast } = useToast();
    const [data, setData] = useState<ReferralSummary | null>(null);
    const [failed, setFailed] = useState(false);

    const load = useCallback(() => {
        setFailed(false);
        getReferrals().then(setData).catch(() => setFailed(true));
    }, []);
    useEffect(load, [load]);

    if (failed) {
        return (
            <div className={`${card} p-5 flex items-center justify-between gap-3`}>
                <p className="text-sm m3-text-on-surface-variant">Could not load your referrals.</p>
                <button type="button" onClick={load} className="text-sm font-bold m3-text-primary">Try again</button>
            </div>
        );
    }
    if (!data) return <div className={`${card} h-40 animate-pulse`} aria-busy="true" aria-label="Loading your referrals" />;

    const money = (n: number) => formatMoneyByCode(n, data.currency);
    const reward = money(data.rewardValue);
    const link = `${window.location.origin}/register?ref=${data.code}`;
    const message = `I run my shop on SalePilot. Set yours up with my code ${data.code}: ${link}`;

    const copy = async (text: string, done: string) => {
        try {
            await navigator.clipboard.writeText(text);
            showToast(done, 'success');
        } catch {
            showToast('Could not copy. Press and hold the text to copy it.', 'error');
        }
    };

    const steps = [
        'Send your link or code to another business owner.',
        'They sign up with it and make their first payment.',
        `You get ${reward}, taken off your next subscription payment.`,
    ];

    return (
        <div className="sp-assistant space-y-4">
            <div className={`${card} p-5`}>
                <p className="text-xs font-bold uppercase tracking-wider m3-text-on-surface-variant">Your credit</p>
                <p className="text-3xl font-bold m3-text-on-surface mt-1">{money(data.balance)}</p>
                <p className="text-sm m3-text-on-surface-variant mt-1">
                    {data.balance > 0
                        ? `Comes off ${data.storeName ? `${data.storeName}'s` : 'your'} next subscription payment.`
                        : `Earn ${reward} for every business you bring to SalePilot, once it makes its first payment.`}
                </p>
                {data.waiting > 0 && (
                    <p className="text-sm m3-text-on-surface mt-2">{money(data.waiting)} more is waiting for you to open a shop of your own.</p>
                )}
            </div>

            <div className={`${card} p-5 space-y-4`}>
                <div>
                    <p className="text-xs font-bold uppercase tracking-wider m3-text-on-surface-variant mb-2">Referral code</p>
                    <div className="flex items-center gap-2">
                        <div className="flex-1 px-4 py-3 m3-bg-surface-container rounded-xl font-bold text-lg m3-text-on-surface text-center tracking-widest select-all">{data.code}</div>
                        <button type="button" aria-label="Copy referral code" onClick={() => copy(data.code, 'Referral code copied!')} className={`${iconButton} m3-bg-surface-high m3-text-on-surface`}><span className="material-symbols-outlined">content_copy</span></button>
                    </div>
                </div>
                <div>
                    <p className="text-xs font-bold uppercase tracking-wider m3-text-on-surface-variant mb-2">Referral link</p>
                    <div className="flex items-center gap-2">
                        <div className="flex-1 min-w-0 px-4 py-3 m3-bg-surface-container rounded-xl text-sm m3-text-on-surface-variant truncate select-all">{link}</div>
                        <button type="button" aria-label="Copy referral link" onClick={() => copy(link, 'Referral link copied!')} className={`${iconButton} m3-bg-surface-high m3-text-on-surface`}><span className="material-symbols-outlined">link</span></button>
                    </div>
                </div>
                <a
                    href={`https://wa.me/?text=${encodeURIComponent(message)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-2 h-12 rounded-xl m3-bg-primary m3-text-on-primary text-sm font-bold active:scale-[0.99] transition"
                >
                    <span className="material-symbols-outlined" style={{ fontSize: 20 }}>share</span>
                    Share on WhatsApp
                </a>
            </div>

            {data.referrals.length > 0 ? (
                <div className={`${card} p-5`}>
                    <div className="flex items-baseline justify-between gap-3 mb-2">
                        <h4 className="text-base font-bold m3-text-on-surface">People you referred ({data.signedUp})</h4>
                        <span className="text-sm m3-text-on-surface-variant">{money(data.totalEarned)} earned</span>
                    </div>
                    <ul>
                        {data.referrals.map((r, i) => (
                            <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold m3-text-on-surface truncate">{r.name}</p>
                                    {r.at && <p className="text-xs m3-text-on-surface-variant">{formatDate(r.at)}</p>}
                                </div>
                                <span className={`text-sm shrink-0 ${r.status === 'rewarded' ? 'font-bold m3-text-primary' : 'm3-text-on-surface-variant'}`}>
                                    {r.status === 'rewarded' ? `+${money(r.reward)}` : 'Not paid yet'}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : (
                <ol className="p-5 rounded-2xl m3-bg-surface-container space-y-3">
                    {steps.map((text, i) => (
                        <li key={text} className="flex gap-3">
                            <span className="shrink-0 w-6 h-6 rounded-lg m3-bg-primary m3-text-on-primary flex items-center justify-center text-xs font-bold">{i + 1}</span>
                            <p className="text-sm m3-text-on-surface-variant leading-relaxed">{text}</p>
                        </li>
                    ))}
                </ol>
            )}
        </div>
    );
};

export default ReferralSection;
