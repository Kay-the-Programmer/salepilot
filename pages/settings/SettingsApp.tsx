import React, { useEffect, useMemo, useState } from 'react';
import { dayStartHourOf, hourLabel } from '../../utils/businessDay';
import ManagerApprovalsCard from '../../components/settings/ManagerApprovalsCard';
import BackupsCard from '../../components/settings/BackupsCard';
import { useNavigate } from 'react-router-dom';
import { useTheme, THEME_PREFERENCE_ICON, THEME_PREFERENCE_LABEL } from '../../contexts/ThemeContext';
import { useAppSwitcher } from '../../contexts/AppSwitcherContext';
import StandaloneTopBar from '../../components/standalone/StandaloneTopBar';
import type { BankAccount, StoreSettings, User } from '../../types';
import { BANK_ACCOUNT_FIELDS } from '../../types';
import { api, buildAssetUrl } from '../../services/api';
import { hasModule, MODULES } from '../../utils/entitlements';
import { announceLogoUpdate } from '../../utils/storeEvents';
import { sanitizeSmsDisplayName, smsSegments, SMS_DISPLAY_NAME_MAX, SMS_SENDER_ID_MAX } from '../../utils/smsSegments';
import '../assistant/assistant.css';
import './settings.css';

// Reused feature sections (logic unchanged)
import ReceiptSetupWizard, { SAMPLE_SALE } from '../../components/receipts/ReceiptSetupWizard';
import ReceiptPaper from '../../components/receipts/ReceiptPaper';
import { buildReceiptBytes } from '../../utils/receiptEscPos';
import { getPaperWidth } from '../../services/thermalPrinter';
import BusinessVerificationSection from '../../components/settings/BusinessVerificationSection';
import { useToast } from '../../contexts/ToastContext';
import SidebarBrand from '../../components/standalone/SidebarBrand';

type Category = 'store' | 'apps' | 'receipts' | 'financial' | 'pos' | 'inventory' | 'verification' | 'billing' | 'backups';

interface SettingsAppProps {
  settings: StoreSettings;
  user: User;
  onSave: (settings: StoreSettings) => void;
  /** The receipt wizard persists on its own, so the app's copy is refreshed
   *  directly rather than through another save. */
  onSettingsSaved?: (settings: StoreSettings) => void;
}

// Grouped by the job the owner is doing, so each setting sits where they'd look for it.
const GROUPS = ['Your shop', 'Selling', 'Account'] as const;
type Group = typeof GROUPS[number];
const CATEGORIES: { id: Category; label: string; icon: string; group: Group; editable?: boolean }[] = [
  { id: 'store', label: 'Store details', icon: 'storefront', group: 'Your shop', editable: true },
  { id: 'apps', label: 'Apps & features', icon: 'apps', group: 'Your shop', editable: true },
  { id: 'verification', label: 'Business verification', icon: 'verified_user', group: 'Your shop' },
  { id: 'pos', label: 'Till & checkout', icon: 'point_of_sale', group: 'Selling', editable: true },
  { id: 'receipts', label: 'Receipts', icon: 'receipt', group: 'Selling' },
  { id: 'financial', label: 'Tax, currency & payments', icon: 'payments', group: 'Selling', editable: true },
  { id: 'inventory', label: 'Stock', icon: 'inventory_2', group: 'Selling', editable: true },
  { id: 'billing', label: 'Plan & billing', icon: 'card_membership', group: 'Account' },
  { id: 'backups', label: 'Backups', icon: 'backup', group: 'Account' },
];

const BANK_FIELD_PLACEHOLDER: Partial<Record<keyof BankAccount, string>> = {
  bankName: 'e.g. Zanaco',
  swiftCode: 'e.g. ZNCOZMLU',
  bankAddress: 'e.g. Cairo Road, Lusaka',
  accountName: 'Account holder',
  accountNumber: '0123456789',
  branchName: 'e.g. Manda Hill',
  branchSortCode: 'e.g. 010056',
};

const inputCls = 'w-full h-11 px-3.5 rounded-xl sp-field border outline-none text-sm m3-text-on-surface m3-placeholder transition';

// Apple-style coloured icon tiles per category.
const tileTone: Record<Category, string> = {
  store: 'm3-bg-primary m3-text-on-primary',
  apps: 'm3-bg-primary-container m3-text-on-primary-container',
  receipts: 'm3-bg-tertiary m3-text-on-tertiary',
  financial: 'm3-bg-secondary m3-text-on-secondary',
  pos: 'm3-bg-tertiary m3-text-on-tertiary',
  inventory: 'm3-bg-primary-container m3-text-on-primary-container',
  verification: 'm3-bg-primary m3-text-on-primary',
  billing: 'm3-bg-secondary m3-text-on-secondary',
  backups: 'm3-bg-tertiary m3-text-on-tertiary',
};

const SettingsApp: React.FC<SettingsAppProps> = ({ settings, user, onSave, onSettingsSaved }) => {
  // Backups replace the whole shop on restore. The server allows the owner
  // only; admins see the section so a manager learns who to ask.
  const visible = (c: { id: Category }) => c.id !== 'backups' || !!user?.isStoreOwner || user?.role === 'admin';
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { preference, cycleTheme } = useTheme();
  const { openAppSwitcher } = useAppSwitcher();
  const [currentSettings, setCurrentSettings] = useState<StoreSettings>(settings);
  // Deep link: /config/<section> opens that section (e.g. the bell's
  // "Notification settings" goes straight to /config/notifications).
  const linkedCategory = (() => {
    const seg = window.location.pathname.split('/')[2];
    return CATEGORIES.find(c => c.id === seg && visible(c))?.id ?? null;
  })();
  const [active, setActive] = useState<Category>(linkedCategory ?? 'store');

  // Accepting mobile money is gated behind the paid "Accept Mobile Money" add-on;
  // stores connect their OWN Lenco account (money settles to them) but must unlock
  // the add-on first — that's how the platform monetizes POS payment volume.
  const hasGateway = hasModule(settings, MODULES.PAYMENT_GATEWAY);

  // Rooms is two questions: has this shop switched it on (lodgeEnabled, saved
  // with the rest of the settings) and does its plan include the booking layer.
  // The switch is disabled rather than hidden when the plan does not, because a
  // guesthouse looking for Rooms deserves to be told what to buy.
  const hasLodge = hasModule(settings, MODULES.LODGE);
  const unlockLodge = () => {
    window.dispatchEvent(new CustomEvent('salepilot:paywall', {
      detail: {
        module: MODULES.LODGE,
        message: 'Unlock Rooms to let rooms by the night: who is in them tonight, what is free, and what the rooms earned.',
      },
    }));
  };

  // The store name is prepended to every text the store sends, so the owner
  // should see what it leaves them to say. An approved sender ID identifies the
  // store on the handset instead, and then nothing is added to the body.
  const smsSenderApproved = currentSettings.smsSenderIdStatus === 'approved' && !!currentSettings.smsSenderId;
  const smsPrefixCost = useMemo(
    () => smsSegments(`${sanitizeSmsDisplayName(currentSettings.smsDisplayName || currentSettings.name || '').trim()}: `),
    [currentSettings.smsDisplayName, currentSettings.name],
  );
  const unlockGateway = () => {
    window.dispatchEvent(new CustomEvent('salepilot:paywall', {
      detail: {
        module: MODULES.PAYMENT_GATEWAY,
        message: 'Unlock Accept Mobile Money to connect your Lenco account and take MTN / Airtel Money payments at checkout.',
      },
    }));
  };
  const [mobileDetail, setMobileDetail] = useState(!!linkedCategory); // Apple-style master→detail push (mobile only)
  const openCategory = (c: Category) => { setActive(c); setMobileDetail(true); };
  const [verificationStatus, setVerificationStatus] = useState<any>(null);
  const [pmName, setPmName] = useState('');
  const [spmName, setSpmName] = useState('');
  const [showReceiptSetup, setShowReceiptSetup] = useState(false);
  // Rarely-touched fields (website, SMS sender ID, currency format, SKU prefix)
  // stay folded away so a new owner sees only what most shops ever change.
  const [showAdvanced, setShowAdvanced] = useState(false);

  // The logo is stored by its own endpoint (multipart) and is deliberately kept
  // out of `currentSettings`: it saves the moment it's picked, so folding it in
  // would light up the "unsaved changes" bar for a change already persisted.
  const [logoUrl, setLogoUrl] = useState<string>(settings.logoUrl || '');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => { setCurrentSettings(settings); }, [settings]);
  useEffect(() => { setLogoUrl(settings.logoUrl || ''); }, [settings]);

  const uploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append('logo', file);
      const r = await api.postFormData<{ logoUrl: string }>('/settings/logo', fd);
      setLogoUrl(r?.logoUrl || '');
      // Tell the rest of the app, so documents printed in this session are branded.
      if (r?.logoUrl) announceLogoUpdate(r.logoUrl);
      showToast('Logo updated. It now heads your documents.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not upload the logo.', 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  const fetchVerificationStatus = async () => {
    try { setVerificationStatus(await api.get<any>('/verification/status')); }
    catch (e) { console.error('Failed to fetch verification status', e); }
  };
  useEffect(() => { fetchVerificationStatus(); }, []);

  const dirty = useMemo(() => JSON.stringify(currentSettings) !== JSON.stringify(settings), [currentSettings, settings]);

  /* --------------------------- logic (unchanged) --------------------------- */
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    if (name === 'currency.symbol' || name === 'currency.code' || name === 'currency.position') {
      const f = name.split('.')[1];
      setCurrentSettings((prev) => ({ ...prev, currency: { ...prev.currency, [f]: value } }));
    } else if (name === 'enableStoreCredit') {
      setCurrentSettings((prev) => ({ ...prev, enableStoreCredit: (e.target as HTMLInputElement).checked }));
    } else if (name === 'pricesIncludeTax') {
      // A select carrying a choice, not a value: 'inclusive' means the shelf
      // price already contains tax and the till extracts it.
      setCurrentSettings((prev) => ({ ...prev, pricesIncludeTax: value === 'inclusive' }));
    } else if (name === 'smsDisplayName') {
      // Cleaned as it is typed, the same way the server will clean it, so the
      // character count beside it is the one that gets charged.
      setCurrentSettings((prev) => ({ ...prev, smsDisplayName: sanitizeSmsDisplayName(value) }));
    } else if (name === 'smsSenderIdRequested') {
      // The networks only carry letters, digits and spaces, up to 11.
      setCurrentSettings((prev) => ({
        ...prev,
        smsSenderIdRequested: value.replace(/[^A-Za-z0-9 ]+/g, '').slice(0, SMS_SENDER_ID_MAX),
      }));
    } else {
      setCurrentSettings((prev) => ({ ...prev, [name]: type === 'number' ? parseFloat(value) || 0 : value }));
    }
  };
  const setPM = (key: 'paymentMethods' | 'supplierPaymentMethods', idx: number, val: string) =>
    setCurrentSettings((prev) => { const m = [...(prev[key] || [])]; m[idx] = { ...m[idx], name: val }; return { ...prev, [key]: m }; });
  const addPM = (key: 'paymentMethods' | 'supplierPaymentMethods', name: string, reset: (s: string) => void) => {
    if (!name.trim()) return;
    setCurrentSettings((prev) => ({ ...prev, [key]: [...(prev[key] || []), { id: `pm_${Date.now()}_${Math.random()}`, name: name.trim() }] }));
    reset('');
  };
  const removePM = (key: 'paymentMethods' | 'supplierPaymentMethods', id: string) =>
    setCurrentSettings((prev) => ({ ...prev, [key]: (prev[key] || []).filter((pm) => pm.id !== id) }));

  /* Bank accounts — saved with the rest of the settings, then reused on every invoice. */
  const setBank = (idx: number, patch: Partial<BankAccount>) =>
    setCurrentSettings((prev) => ({
      ...prev,
      bankAccounts: (prev.bankAccounts || []).map((b, i) => (i === idx ? { ...b, ...patch } : b)),
    }));
  const addBank = () =>
    setCurrentSettings((prev) => ({
      ...prev,
      bankAccounts: [
        ...(prev.bankAccounts || []),
        {
          id: `bank_${Date.now()}`, bankName: '', swiftCode: '', bankAddress: '',
          accountName: prev.name || '', accountNumber: '', branchName: '', branchSortCode: '',
          showOnInvoices: true,
        },
      ],
    }));
  const removeBank = (id: string) =>
    setCurrentSettings((prev) => ({ ...prev, bankAccounts: (prev.bankAccounts || []).filter((b) => b.id !== id) }));

  const handleSave = () => { onSave(currentSettings); showToast('Settings saved.', 'success'); };
  const handleReset = () => setCurrentSettings(settings);

  const meta = CATEGORIES.find((c) => c.id === active)!;

  return (
    <div className="sp-assistant sp-settings h-full flex overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex flex-col w-72 flex-shrink-0 m3-bg-surface border-r m3-border-outline-variant">
        <SidebarBrand label="Store Settings" className="sp-brand--inset" />
        <nav className="flex-1 px-3 py-2 overflow-y-auto sp-scroll">
          {GROUPS.map((grp) => (
            <div key={grp} className="mb-2">
              <p className="text-xs font-bold uppercase tracking-wider m3-text-on-surface-variant px-3 py-2">{grp}</p>
              {CATEGORIES.filter((c) => c.group === grp && visible(c)).map((c) => (
                <button key={c.id} onClick={() => setActive(c.id)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${active === c.id ? 'm3-bg-primary-fixed m3-text-primary' : 'm3-text-on-surface-variant hover:m3-bg-surface-high'}`}>
                  <span className="material-symbols-outlined" style={{ fontSize: 22, fontVariationSettings: active === c.id ? "'FILL' 1" : undefined }}>{c.icon}</span>{c.label}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="px-3 py-3 space-y-1 border-t m3-border-outline-variant">
          <button onClick={openAppSwitcher} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold m3-text-on-surface-variant hover:m3-bg-surface-high transition"><span className="material-symbols-outlined" style={{ fontSize: 22 }}>apps</span>SalePilot Apps</button>
          <button onClick={cycleTheme} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold m3-text-on-surface-variant hover:m3-bg-surface-high transition"><span className="material-symbols-outlined" style={{ fontSize: 22 }}>{THEME_PREFERENCE_ICON[preference]}</span>{THEME_PREFERENCE_LABEL[preference]}</button>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex-1 min-h-0 flex flex-col">
        {/* Mobile master list (Apple Settings style) */}
        <div className={`md:hidden flex-1 min-h-0 overflow-y-auto sp-scroll m3-bg-surface-low ${mobileDetail ? 'hidden' : 'block'}`}>
          <StandaloneTopBar
            label="Store Settings"
            currentRoute="config"
          />

          {/* Store banner row */}
          <div className="px-4 mt-4 mb-4">
            <button onClick={() => openCategory('store')} className="w-full flex items-center gap-3 p-3 rounded-2xl m3-bg-surface-lowest shadow-sm active:scale-[0.99] transition">
              <span className="w-14 h-14 rounded-full m3-bg-primary-fixed m3-text-primary flex items-center justify-center shrink-0"><span className="material-symbols-outlined" style={{ fontSize: 28 }}>storefront</span></span>
              <span className="min-w-0 flex-1 text-left"><span className="block text-base font-bold m3-text-on-surface truncate">{currentSettings.name || 'Your store'}</span><span className="block text-sm m3-text-on-surface-variant">Store profile & configuration</span></span>
              <span className="material-symbols-outlined m3-text-outline" style={{ fontSize: 22 }}>chevron_right</span>
            </button>
          </div>

          {GROUPS.map((grp) => (
            <div key={grp} className="px-4 mb-5">
              <p className="text-xs font-semibold m3-text-on-surface-variant px-3 pb-1.5">{grp}</p>
              <div className="rounded-2xl m3-bg-surface-lowest shadow-sm overflow-hidden">
                {CATEGORIES.filter((c) => c.group === grp && visible(c)).map((c, idx, arr) => (
                  <button key={c.id} onClick={() => openCategory(c.id)} className="w-full flex items-center gap-3 pl-3 active:m3-bg-surface-high transition">
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${tileTone[c.id]}`}><span className="material-symbols-outlined" style={{ fontSize: 20, fontVariationSettings: "'FILL' 1" }}>{c.icon}</span></span>
                    <span className={`flex-1 flex items-center justify-between py-3.5 pr-3 ${idx < arr.length - 1 ? 'border-b m3-border-outline-variant' : ''}`}>
                      <span className="text-base font-medium m3-text-on-surface text-left">{c.label}</span>
                      <span className="material-symbols-outlined m3-text-outline" style={{ fontSize: 22 }}>chevron_right</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}

        </div>

        {/* Mobile detail back bar */}
        {mobileDetail && (
          <header className="md:hidden flex-shrink-0 h-14 m3-bg-surface border-b m3-border-outline-variant flex items-center px-2 z-20 relative">
            <button onClick={() => setMobileDetail(false)} className="flex items-center m3-text-primary font-semibold active:scale-95 transition"><span className="material-symbols-outlined" style={{ fontSize: 26 }}>chevron_left</span>Settings</button>
            <span className="absolute left-1/2 -translate-x-1/2 font-bold m3-text-on-surface">{meta.label}</span>
          </header>
        )}

        {/* Content (desktop always; mobile only in detail) */}
        <main className={`${mobileDetail ? 'block' : 'hidden'} md:block flex-1 min-h-0 overflow-y-auto sp-scroll px-4 md:px-8 py-6`}>
          <div className="max-w-2xl mx-auto w-full pb-28">
            <h2 className="text-2xl md:text-3xl font-bold m3-text-on-surface mb-1">{meta.label}</h2>
            <p className="text-sm m3-text-on-surface-variant mb-5">{descriptions[active]}</p>
            {(active === 'store' || active === 'financial' || active === 'inventory') && (
              <button type="button" onClick={() => setShowAdvanced(v => !v)}
                className="mb-4 text-sm font-semibold m3-text-primary inline-flex items-center gap-1">
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>{showAdvanced ? 'expand_less' : 'tune'}</span>
                {showAdvanced ? 'Hide advanced options' : 'Show advanced options'}
              </button>
            )}

            {active === 'store' && (
              <Card>
                {/* Heads every quotation, invoice, receipt and delivery note. */}
                <Field label="Company logo">
                  <div className="flex items-center gap-3">
                    {/* White plate under a real logo: most are dark ink on transparent. */}
                    <span className={`w-16 h-16 rounded-xl border m3-border-outline-variant flex items-center justify-center overflow-hidden shrink-0 ${logoUrl ? 'bg-white' : 'm3-bg-surface-high'}`}>
                      {logoUrl ? (
                        <img src={buildAssetUrl(logoUrl)} alt="Company logo" className="w-full h-full object-contain" />
                      ) : (
                        <span className="material-symbols-outlined m3-text-on-surface-variant" style={{ fontSize: 26 }}>add_photo_alternate</span>
                      )}
                    </span>
                    <div className="min-w-0">
                      <label className={`inline-flex items-center gap-1.5 h-10 px-4 rounded-xl font-semibold text-sm cursor-pointer active:scale-95 transition ${uploadingLogo ? 'm3-bg-surface-high m3-text-on-surface-variant' : 'm3-bg-primary m3-text-on-primary'}`}>
                        <span className="material-symbols-outlined" style={{ fontSize: 18 }}>upload</span>
                        {uploadingLogo ? 'Uploading…' : logoUrl ? 'Replace logo' : 'Upload logo'}
                        <input type="file" accept="image/*" className="sr-only" disabled={uploadingLogo} onChange={uploadLogo} />
                      </label>
                      <p className="text-xs m3-text-on-surface-variant mt-1.5">
                        Prints at the top of quotations, invoices, receipts and delivery notes.
                      </p>
                    </div>
                  </div>
                </Field>
                <Field label="Store name"><input className={inputCls} name="name" value={currentSettings.name || ''} onChange={handleChange} placeholder="My Store" /></Field>
                <Field label="Contact email"><input className={inputCls} type="email" name="email" value={currentSettings.email || ''} onChange={handleChange} placeholder="store@email.com" /></Field>
                <Field label="Phone number"><input className={inputCls} type="tel" name="phone" value={currentSettings.phone || ''} onChange={handleChange} placeholder="+260…" /></Field>
                {showAdvanced && <Field label="Website"><input className={inputCls} name="website" value={currentSettings.website || ''} onChange={handleChange} placeholder="https://…" /></Field>}
                <Field label="Address"><textarea className={`${inputCls} h-auto py-3`} rows={3} name="address" value={currentSettings.address || ''} onChange={handleChange} placeholder="123 Main Street, City" /></Field>
                {/* Both print on receipts, delivery notes, quotations and invoices. */}
                <Field label="TPIN">
                  <input className={inputCls} name="tpin" value={currentSettings.tpin || ''} onChange={handleChange} placeholder="e.g. 2001554857" />
                </Field>
                {showAdvanced && <Field label="Trading line">
                  <input className={inputCls} name="businessTagline" value={currentSettings.businessTagline || ''} onChange={handleChange} placeholder="e.g. Office Furniture, Stationery & General Dealing" />
                </Field>}
                {/*
                  Who a customer sees an SMS from. Every store on SalePilot shares
                  one SMS account, so without this a recipient has no way to tell
                  which shop texted them.
                */}
                <Field label="Name on text messages">
                  <input
                    className={inputCls}
                    name="smsDisplayName"
                    value={currentSettings.smsDisplayName ?? ''}
                    onChange={handleChange}
                    maxLength={SMS_DISPLAY_NAME_MAX}
                    placeholder={currentSettings.name || 'My Store'}
                  />
                  {smsSenderApproved ? (
                    <p className="text-xs text-brand-text-muted mt-1.5">
                      Your messages already arrive from “{currentSettings.smsSenderId}”, so this name isn’t added to them.
                    </p>
                  ) : (
                    <p className="text-xs text-brand-text-muted mt-1.5">
                      Added in front of every text you send, so customers know it’s you:
                      “<strong>{(currentSettings.smsDisplayName || currentSettings.name || 'My Store').trim()}: </strong>
                      Your order is ready.” It counts towards the {smsPrefixCost.limit}-character message,
                      leaving {Math.max(0, smsPrefixCost.limit - smsPrefixCost.characters)} characters for what you type.
                    </p>
                  )}
                </Field>
                {showAdvanced && <Field label="Sender ID (optional)">
                  <input
                    className={inputCls}
                    name="smsSenderIdRequested"
                    value={currentSettings.smsSenderIdRequested ?? currentSettings.smsSenderId ?? ''}
                    onChange={handleChange}
                    maxLength={SMS_SENDER_ID_MAX}
                    disabled={smsSenderApproved}
                    placeholder="e.g. KAYHW"
                  />
                  <p className="text-xs text-brand-text-muted mt-1.5">
                    {smsSenderApproved
                      ? currentSettings.smsSenderIdRequested
                        // Still approved and still sending as the old ID: a request
                        // in review never takes the working one out of service.
                        ? `Approved — texts arrive from “${currentSettings.smsSenderId}”. Your request to change it to “${currentSettings.smsSenderIdRequested}” is awaiting approval.`
                        : `Approved — texts arrive from “${currentSettings.smsSenderId}” instead of a shortcode.`
                      : currentSettings.smsSenderIdRequested
                        ? `“${currentSettings.smsSenderIdRequested}” is awaiting approval. Until then your store name is added to the message instead.`
                        : currentSettings.smsSenderIdStatus === 'rejected'
                          ? 'That sender ID wasn’t approved. Register it with MTN, Airtel and Zamtel through Africa’s Talking first, then ask again.'
                          : 'Up to 11 letters and numbers, shown instead of a shortcode. You must register it with MTN, Airtel and Zamtel yourself (via Africa’s Talking) — we then verify and approve it, since an unregistered name is blocked by the networks.'}
                  </p>
                </Field>}
              </Card>
            )}

            {active === 'financial' && (
              <>
                <Card>
                  <Field label="Tax rate (%)"><input className={inputCls} type="number" name="taxRate" value={currentSettings.taxRate ?? 0} onChange={handleChange} placeholder="0" /></Field>
                  <Field label="Shelf prices">
                    <select
                      className={inputCls}
                      name="pricesIncludeTax"
                      value={currentSettings.pricesIncludeTax ? 'inclusive' : 'exclusive'}
                      onChange={handleChange}
                    >
                      <option value="exclusive">Tax added at the till</option>
                      <option value="inclusive">Tax already included in the price</option>
                    </select>
                    <p className="text-xs text-brand-text-muted mt-1.5">
                      Changes what customers pay. With tax included, a {currentSettings.currency?.symbol || 'K'}116
                      shelf price stays {currentSettings.currency?.symbol || 'K'}116 and the tax is taken out of it;
                      otherwise tax is added on top at the till.
                    </p>
                  </Field>
                  {showAdvanced && <div className="grid grid-cols-3 gap-3">
                    <Field label="Symbol"><input className={inputCls} name="currency.symbol" value={currentSettings.currency?.symbol || ''} onChange={handleChange} placeholder="K" /></Field>
                    <Field label="Code"><input className={inputCls} name="currency.code" value={currentSettings.currency?.code || ''} onChange={handleChange} placeholder="ZMW" /></Field>
                    <Field label="Position">
                      <select className={inputCls} name="currency.position" value={currentSettings.currency?.position || 'before'} onChange={handleChange}>
                        <option value="before">Before (K100)</option>
                        <option value="after">After (100K)</option>
                      </select>
                    </Field>
                  </div>}
                </Card>
                <p className="text-xs font-bold uppercase tracking-wide m3-text-on-surface-variant mt-4 mb-2 px-1">Bank accounts on invoices</p>
                <Card>
                  <p className="text-sm m3-text-on-surface-variant -mt-1">
                    Saved once and printed on every invoice under “Payment details”, so customers know where to pay.
                  </p>
                  {(currentSettings.bankAccounts || []).length === 0 && (
                    <p className="text-sm m3-text-on-surface-variant">No bank accounts yet.</p>
                  )}
                  {(currentSettings.bankAccounts || []).map((bank, i) => (
                    <div key={bank.id} className="rounded-xl border m3-border-outline-variant p-3 space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold m3-text-on-surface flex-1 truncate">
                          {bank.bankName || `Account ${i + 1}`}
                        </span>
                        <label className="flex items-center gap-1.5 text-xs font-semibold m3-text-on-surface-variant cursor-pointer">
                          <input type="checkbox" checked={bank.showOnInvoices !== false}
                            onChange={(e) => setBank(i, { showOnInvoices: e.target.checked })} />
                          Show on invoices
                        </label>
                        <button onClick={() => removeBank(bank.id)} aria-label={`Remove ${bank.bankName || `account ${i + 1}`}`}
                          className="w-9 h-9 flex items-center justify-center rounded-xl m3-text-on-surface-variant hover:m3-text-error hover:m3-bg-error-container transition shrink-0">
                          <span className="material-symbols-outlined" style={{ fontSize: 20 }}>delete</span>
                        </button>
                      </div>
                      {/* Same seven rows, in the same order, as the invoice prints. */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {BANK_ACCOUNT_FIELDS.map(({ key, label }) => (
                          <Field key={key} label={label}>
                            <input
                              className={inputCls}
                              value={(bank[key] as string) || ''}
                              onChange={(e) => setBank(i, { [key]: e.target.value } as Partial<BankAccount>)}
                              placeholder={BANK_FIELD_PLACEHOLDER[key] || ''}
                            />
                          </Field>
                        ))}
                      </div>
                    </div>
                  ))}
                  <button onClick={addBank} className="h-11 px-4 rounded-xl m3-bg-primary m3-text-on-primary font-semibold active:scale-95 transition inline-flex items-center gap-1.5">
                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span>Add bank account
                  </button>
                </Card>

                <p className="text-xs font-bold uppercase tracking-wide m3-text-on-surface-variant mt-4 mb-2 px-1">Accept mobile money (Lenco)</p>
                {hasGateway ? (
                  <Card>
                    <p className="text-sm m3-text-on-surface-variant mb-3 px-1">
                      Connect your own Lenco account to take MTN / Airtel Money at checkout. Payments settle directly to you.
                    </p>
                    <Field label="Lenco public key"><input className={inputCls} name="lencoPublicKey" value={currentSettings.lencoPublicKey || ''} onChange={handleChange} placeholder="pk_live_…" /></Field>
                    <Field label="Lenco secret key"><input className={inputCls} type="password" name="lencoSecretKey" autoComplete="off" value={currentSettings.lencoSecretKey || ''} onChange={handleChange} placeholder={currentSettings.lencoSecretKeySet ? 'Saved. Type a new one to replace it' : 'sk_live_…'} /></Field>
                    <ol className="text-xs m3-text-on-surface-variant mt-1 px-1 list-decimal list-inside space-y-0.5">
                      <li>Sign in to your Lenco account (or open one at lenco.co).</li>
                      <li>Go to <strong>Settings → API keys</strong>.</li>
                      <li>Copy the public key and the secret key into the two boxes above, then Save.</li>
                    </ol>
                  </Card>
                ) : (
                  <Card>
                    <div className="text-center py-6 px-4">
                      <div className="mx-auto w-12 h-12 rounded-xl m3-bg-secondary-fixed m3-text-secondary flex items-center justify-center">
                        <span className="material-symbols-rounded">lock</span>
                      </div>
                      <h4 className="mt-3 text-base font-extrabold m3-text-on-surface">Accept Mobile Money</h4>
                      <p className="mt-1 text-sm m3-text-on-surface-variant max-w-sm mx-auto">
                        Unlock this add-on to connect your own Lenco account and take MTN / Airtel Money payments at checkout. Payments settle directly to your account.
                      </p>
                      <button type="button" onClick={unlockGateway}
                        className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-xl m3-bg-primary m3-text-on-primary transition-all active:scale-95">
                        <span className="material-symbols-rounded text-lg">auto_awesome</span>
                        Unlock add-on
                      </button>
                    </div>
                  </Card>
                )}
                <PaymentMethods title="Supplier payment methods" items={currentSettings.supplierPaymentMethods || []} onEdit={(i, v) => setPM('supplierPaymentMethods', i, v)} onRemove={(id) => removePM('supplierPaymentMethods', id)} value={spmName} setValue={setSpmName} onAdd={() => addPM('supplierPaymentMethods', spmName, setSpmName)} />
              </>
            )}

            {active === 'apps' && (
              <>
                {/* The one screen that answers "where is the Menu app?".
                    The business type is picked once at registration and there
                    is no way back to it, so a shop that opened a kitchen or
                    started letting a room was stuck with day one's apps. These
                    switches are the way back. A Super Admin can set the same
                    two for a store that phones in instead. */}
                <Card>
                  <div className="flex items-center gap-3">
                    <span className="w-11 h-11 rounded-xl m3-bg-primary-fixed m3-text-primary flex items-center justify-center"><span className="material-symbols-outlined">apps</span></span>
                    <div>
                      <p className="font-bold m3-text-on-surface">Apps for your business</p>
                      <p className="text-xs m3-text-on-surface-variant">Switch on what you run. Everything off is hidden from your app list, so nobody wades through tiles they never use.</p>
                    </div>
                  </div>
                </Card>

                <AppToggle
                  icon="restaurant_menu"
                  title="Menu & table service"
                  on={currentSettings.businessMode === 'hospitality'}
                  onToggle={(on) => setCurrentSettings((prev) => ({ ...prev, businessMode: on ? 'hospitality' : 'retail' }))}
                  blurb="For a restaurant, bar, cafe or takeaway. The till sells from menu sections instead of a product grid, bills stay open while a table keeps ordering, and you can print a bill before payment."
                  adds={['The Menu app — sections, dishes and drinks', 'Open bills at the till', 'Table codes customers scan to order from their phone']}
                  note="Nothing already sold changes, and you can switch back at any time."
                />

                <AppToggle
                  icon="hotel"
                  title="Rooms & bookings"
                  on={currentSettings.lodgeEnabled === true}
                  onToggle={(on) => setCurrentSettings((prev) => ({ ...prev, lodgeEnabled: on }))}
                  blurb="For a lodge, guesthouse or anywhere that lets a room by the night. Rooms, who is in them tonight, and what they earned."
                  adds={['The Rooms app — rooms, bookings and room revenue', 'A stay is settled at the till like any other sale']}
                  locked={!hasLodge}
                  lockedLabel="Included from a higher plan"
                  onUnlock={unlockLodge}
                />

                <AppToggle
                  icon="inventory_2"
                  title="Wholesale selling"
                  on={currentSettings.wholesaleEnabled === true}
                  onToggle={(on) => setCurrentSettings((prev) => ({ ...prev, wholesaleEnabled: on }))}
                  blurb="For a shop that also sells in bulk. Set a wholesale price, cheaper prices for larger quantities, and cartons or dozens sold whole. The till works out the right price as you sell."
                  adds={['Wholesale, bulk and pack prices on each product', 'A wholesale buyer tick on each customer', 'Cartons added in one tap, or by scanning the carton']}
                  next={settings.wholesaleEnabled && currentSettings.wholesaleEnabled ? { label: 'Set wholesale prices', onClick: () => navigate('/inv/wholesale') } : undefined}
                  note="These prices apply on the web till. The Windows and Android apps still charge the normal selling price."
                />

                <Card>
                  <p className="text-sm font-semibold m3-text-on-surface">Not here?</p>
                  <p className="text-xs m3-text-on-surface-variant">
                    Every other app — the till, stock, customers, books, buying stock — is part of every shop and needs no switch.
                    What your plan includes is on <button type="button" onClick={() => navigate('/subscription')} className="underline font-semibold m3-text-primary">Plan &amp; billing</button>.
                  </p>
                </Card>
              </>
            )}

            {active === 'receipts' && (
              <Card>
                {/* Built from the same bytes the printer is sent, so this is
                    the receipt rather than a picture of one. */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <div className="flex-1">
                    <p className="text-sm font-bold m3-text-on-surface">Your receipt</p>
                    <p className="mt-1 text-xs m3-text-on-surface-variant">
                      This is exactly what prints, using your current details and a sample sale.
                      To change what appears on it, walk through the four short steps.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowReceiptSetup(true)}
                      className="mt-4 w-full rounded-xl m3-bg-primary m3-text-on-primary px-4 py-3 text-sm font-bold sm:w-auto"
                    >
                      Set up my receipt
                    </button>
                    <p className="mt-3 text-xs m3-text-on-surface-variant">
                      Your logo is not shown: a thermal printer prints text only, so the logo
                      appears on PDF invoices but never on a till receipt.
                    </p>
                  </div>
                  <ReceiptPaper
                    bytes={buildReceiptBytes(SAMPLE_SALE, currentSettings, { paperWidth: getPaperWidth() })}
                    paperWidth={getPaperWidth()}
                  />
                </div>
              </Card>
            )}

            {active === 'pos' && (
              <>
                {/* The Windows till is a till setting, not an app of its own: it
                    keeps selling when the internet drops. */}
                <Card>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold m3-text-on-surface">Till on Windows</p>
                      <p className="text-xs m3-text-on-surface-variant">Install the desktop till — it keeps selling when the internet drops.</p>
                    </div>
                    <button type="button" onClick={() => navigate('/downloads')} className="px-3 py-2 rounded-lg m3-bg-surface-high m3-text-primary text-sm font-semibold whitespace-nowrap">Install</button>
                  </div>
                </Card>
                {/* Bars trade past midnight: without this their 01:30 sales were
                    counted with the next afternoon's shift on every day-end
                    report. The server cuts its reports at the same hour. */}
                <Card>
                  <Field label="Trading day starts at">
                    <select
                      value={String(dayStartHourOf(currentSettings))}
                      onChange={(e) => {
                        const h = Number(e.target.value);
                        setCurrentSettings((prev) => ({ ...prev, dayStartHour: h }));
                      }}
                      className={inputCls}
                    >
                      {Array.from({ length: 12 }, (_, h) => (
                        <option key={h} value={h}>
                          {h === 0 ? '00:00 — midnight (calendar day)' : `${hourLabel(h)} — sales before ${hourLabel(h)} count for the night before`}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <p className="mt-2 text-xs m3-text-on-surface-variant">
                    For a bar or restaurant open past midnight, pick an hour after you close. Day-end reports, "Today" and the daily sales list then keep the whole night together.
                  </p>
                </Card>
                <Card>
                  {/* The till's shape is one decision with the Menu app, so it
                      is made once, on Apps & features. Two screens offering the
                      same switch is how a shop ends up unsure which one won. */}
                  <Field label="Till style">
                    <div className="flex items-center justify-between gap-3 rounded-xl m3-bg-surface-high px-3.5 py-3">
                      <p className="text-sm font-semibold m3-text-on-surface">
                        {currentSettings.businessMode === 'hospitality'
                          ? 'Restaurant, bar or cafe — menu and open bills'
                          : 'Shop — product grid, pay as you go'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setActive('apps')}
                        className="shrink-0 text-sm font-semibold m3-text-primary underline"
                      >
                        Change
                      </button>
                    </div>
                    <p className="text-xs text-brand-text-muted mt-1.5">
                      Set by the <strong>Menu &amp; table service</strong> switch on Apps &amp; features, which is also
                      where the Menu app is switched on.
                    </p>
                  </Field>
                  <Field label="Receipt footer message"><textarea className={`${inputCls} h-auto py-3`} rows={2} name="receiptMessage" value={currentSettings.receiptMessage || ''} onChange={handleChange} placeholder="Thank you for shopping with us!" /></Field>
                  <label className="flex items-center justify-between py-1 cursor-pointer">
                    <span className="text-sm font-semibold m3-text-on-surface">Enable store credit</span>
                    <span className={`relative w-12 h-7 rounded-full transition-colors ${currentSettings.enableStoreCredit ? 'm3-bg-primary' : 'sp-track-off'}`}>
                      <input type="checkbox" name="enableStoreCredit" checked={!!currentSettings.enableStoreCredit} onChange={handleChange} className="sr-only" />
                      <span className="absolute top-1 w-5 h-5 rounded-full sp-knob shadow transition-all" style={{ left: currentSettings.enableStoreCredit ? 24 : 4 }} />
                    </span>
                  </label>
                </Card>
                <PaymentMethods title="Customer payment methods" items={currentSettings.paymentMethods || []} onEdit={(i, v) => setPM('paymentMethods', i, v)} onRemove={(id) => removePM('paymentMethods', id)} value={pmName} setValue={setPmName} onAdd={() => addPM('paymentMethods', pmName, setPmName)} />
                <ManagerApprovalsCard
                  settings={currentSettings}
                  onChange={(overrideThresholds) => setCurrentSettings((prev) => ({ ...prev, overrideThresholds } as any))}
                  inputCls={inputCls}
                />
              </>
            )}

            {active === 'inventory' && (
              <Card>
                <Field label="Low stock threshold"><input className={inputCls} type="number" name="lowStockThreshold" value={currentSettings.lowStockThreshold ?? 0} onChange={handleChange} placeholder="10" /></Field>
                {showAdvanced && <Field label="SKU prefix"><input className={inputCls} name="skuPrefix" value={currentSettings.skuPrefix || ''} onChange={handleChange} placeholder="SP-" /></Field>}
              </Card>
            )}

            {active === 'billing' && (
              <Card>
                <div className="flex items-center gap-3 mb-4">
                  <span className="w-11 h-11 rounded-xl m3-bg-primary-fixed m3-text-primary flex items-center justify-center"><span className="material-symbols-outlined">card_membership</span></span>
                  <div><p className="font-bold m3-text-on-surface">Subscription & billing</p><p className="text-xs m3-text-on-surface-variant">Manage your plan, invoices and payment.</p></div>
                </div>
                <button onClick={() => navigate('/subscription')} className="w-full py-3 rounded-xl m3-bg-primary m3-text-on-primary font-semibold active:scale-95 transition">Open subscription</button>
              </Card>
            )}

            {active === 'backups' && <BackupsCard inputCls={inputCls} />}

            {/* Reused feature sections (logic unchanged) */}
            {active === 'verification' && (
              <div className="m3-feature space-y-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider m3-text-on-surface-variant mb-2 px-1">Business verification</p>
                  <BusinessVerificationSection isEditing={true} verificationStatus={verificationStatus} onUploadSuccess={fetchVerificationStatus} />
                </div>
              </div>
            )}
          </div>
        </main>

        {/* Sticky save bar (editable categories only) */}
        {meta.editable && dirty && (
          <div className={`${mobileDetail ? 'flex' : 'hidden'} md:flex flex-shrink-0 px-4 md:px-8 py-3 border-t m3-border-outline-variant m3-bg-surface items-center justify-between gap-3 sp-fade-in`}>
            <span className="text-sm m3-text-on-surface-variant hidden sm:block">You have unsaved changes</span>
            <div className="flex gap-2 ml-auto">
              <button onClick={handleReset} className="px-4 py-2.5 rounded-xl text-sm font-semibold m3-bg-surface-high m3-text-on-surface active:scale-95 transition">Discard</button>
              <button onClick={handleSave} className="px-5 py-2.5 rounded-xl text-sm font-semibold m3-bg-primary m3-text-on-primary active:scale-95 transition flex items-center gap-1.5"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>save</span>Save changes</button>
            </div>
          </div>
        )}
      </div>

      <ReceiptSetupWizard
        isOpen={showReceiptSetup}
        onClose={() => setShowReceiptSetup(false)}
        settings={currentSettings}
        onSaved={(s) => { setCurrentSettings(s); onSettingsSaved?.(s); }}
      />
    </div>
  );
};

const descriptions: Record<Category, string> = {
  store: 'Your business name and contact information.',
  apps: 'Switch on the Menu app, Rooms and the rest of what you run.',
  receipts: 'See your receipt and set up what prints on it.',
  financial: 'Tax rate, currency, bank accounts and mobile-money keys.',
  pos: 'Receipt message, store credit and payment methods.',
  inventory: 'Stock alerts and SKU formatting.',
  verification: 'Upload your business documents for verification.',
  billing: 'Manage your subscription and invoices.',
  backups: 'Copies of your shop in your Google Drive, and restoring from them.',
};

/**
 * One app, one switch, and what switching it on actually gets you.
 *
 * The list matters: "Menu & table service" means nothing to someone looking for
 * the screen where they type in their dishes, so the card names the app it
 * adds. `locked` is for an app the plan does not include — shown, disabled, and
 * saying so, rather than quietly missing.
 */
const AppToggle: React.FC<{
  icon: string;
  title: string;
  blurb: string;
  adds: string[];
  on: boolean;
  onToggle: (on: boolean) => void;
  note?: string;
  /** Where to go next, once it is on and saved. */
  next?: { label: string; onClick: () => void };
  locked?: boolean;
  lockedLabel?: string;
  onUnlock?: () => void;
}> = ({ icon, title, blurb, adds, on, onToggle, note, next, locked, lockedLabel, onUnlock }) => (
  <Card>
    <div className="flex items-start gap-3">
      <span className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${on && !locked ? 'm3-bg-primary m3-text-on-primary' : 'm3-bg-surface-high m3-text-on-surface-variant'}`}>
        <span className="material-symbols-outlined" style={{ fontVariationSettings: on && !locked ? "'FILL' 1" : undefined }}>{icon}</span>
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="font-bold m3-text-on-surface">{title}</p>
          {locked && lockedLabel && (
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full m3-bg-surface-high m3-text-on-surface-variant">{lockedLabel}</span>
          )}
        </div>
        <p className="text-xs m3-text-on-surface-variant mt-0.5">{blurb}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on && !locked}
        aria-label={title}
        disabled={locked}
        onClick={() => (locked ? onUnlock?.() : onToggle(!on))}
        className={`shrink-0 w-12 h-7 rounded-full p-0.5 transition-colors ${on && !locked ? 'm3-bg-primary' : 'sp-track-off'} ${locked ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <span className="block w-6 h-6 sp-knob rounded-full shadow transition-transform" style={{ transform: on && !locked ? 'translateX(20px)' : 'translateX(0)' }} />
      </button>
    </div>
    <ul className="space-y-1.5 pl-1">
      {adds.map((a) => (
        <li key={a} className="flex items-start gap-2">
          <span className="material-symbols-outlined m3-text-primary shrink-0" style={{ fontSize: 17, fontVariationSettings: "'FILL' 1" }}>check_circle</span>
          <span className="text-xs m3-text-on-surface-variant">{a}</span>
        </li>
      ))}
    </ul>
    {note && <p className="text-xs m3-text-on-surface-variant">{note}</p>}
    {next && (
      <button type="button" onClick={next.onClick} className="w-full py-2.5 rounded-xl m3-bg-primary m3-text-on-primary text-sm font-semibold active:scale-95 transition">
        {next.label}
      </button>
    )}
    {locked && onUnlock && (
      <button type="button" onClick={onUnlock} className="w-full py-2.5 rounded-xl m3-bg-primary m3-text-on-primary text-sm font-semibold active:scale-95 transition">
        See what unlocks it
      </button>
    )}
  </Card>
);

const Card: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="m3-bg-surface-lowest rounded-2xl border m3-border-outline-variant shadow-sm p-5 space-y-4">{children}</div>
);

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block">
    <span className="text-sm font-semibold m3-text-on-surface-variant">{label}</span>
    <div className="mt-1.5">{children}</div>
  </label>
);

const PaymentMethods: React.FC<{ title: string; items: { id: string; name: string }[]; onEdit: (i: number, v: string) => void; onRemove: (id: string) => void; value: string; setValue: (s: string) => void; onAdd: () => void }> = ({ title, items, onEdit, onRemove, value, setValue, onAdd }) => (
  <div className="mt-3">
    <p className="text-xs font-bold uppercase tracking-wide m3-text-on-surface-variant mb-2 px-1">{title}</p>
    <div className="m3-bg-surface-lowest rounded-2xl border m3-border-outline-variant shadow-sm p-4 space-y-2">
      {items.length === 0 && <p className="text-sm m3-text-on-surface-variant">None added yet.</p>}
      {items.map((pm, i) => (
        <div key={pm.id} className="flex items-center gap-2">
          <input className={inputCls} value={pm.name} onChange={(e) => onEdit(i, e.target.value)} />
          <button onClick={() => onRemove(pm.id)} className="w-10 h-10 flex items-center justify-center rounded-xl m3-text-on-surface-variant hover:m3-text-error hover:m3-bg-error-container transition shrink-0"><span className="material-symbols-outlined" style={{ fontSize: 20 }}>delete</span></button>
        </div>
      ))}
      <div className="flex items-center gap-2 pt-1">
        <input className={inputCls} value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onAdd(); } }} placeholder="Add a method…" />
        <button onClick={onAdd} className="h-11 px-4 rounded-xl m3-bg-primary m3-text-on-primary font-semibold active:scale-95 transition flex items-center gap-1 shrink-0"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span></button>
      </div>
    </div>
  </div>
);

export default SettingsApp;
