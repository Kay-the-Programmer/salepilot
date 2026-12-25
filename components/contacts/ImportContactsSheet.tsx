import React, { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Banner, Sheet } from '../standalone/AppKit';
import { Icon } from '../crm/CrmBits';
import { api } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { decodeVcardFile, parseVcards } from '../../utils/vcard';
import { phoneSearchNeedle } from '../../utils/phone';
import { buildDrafts, ContactDraft, ContactKind, importContacts, KnownContact, knownMatcher } from './contactImport';
import './contacts.css';

/** Phones name the type differently, so ask by extension and by every type. */
const ACCEPT = '.vcf,.vcard,text/vcard,text/x-vcard,text/directory';
/** A phone book with photographs runs to tens of megabytes; past this a phone runs out of memory. */
const MAX_BYTES = 80 * 1024 * 1024;

const plural = (n: number, kind: ContactKind) => `${n} ${n === 1 ? kind.slice(0, -1) : kind}`;

/**
 * Add customers or suppliers from a phone's contact file: choose the file,
 * tick who belongs, import.
 *
 * Nobody is ticked to begin with. A phone book is family and doctors as well as
 * customers, and once imported every member of staff can see it.
 */
const ImportContactsSheet: React.FC<{
    kind: ContactKind;
    /** Who is already saved, so they are not added twice. */
    existing: KnownContact[];
    onClose: () => void;
    /** Reload the list after contacts were saved. */
    onImported?: () => unknown;
}> = ({ kind, existing, onClose, onImported }) => {
    const { showToast } = useToast();
    const input = useRef<HTMLInputElement>(null);
    const stop = useRef(false);
    const [drafts, setDrafts] = useState<ContactDraft[] | null>(null);
    const [repeats, setRepeats] = useState(0);
    const [picked, setPicked] = useState<Set<number>>(new Set());
    const [saved, setSaved] = useState<Set<number>>(new Set());
    const [search, setSearch] = useState('');
    const [reading, setReading] = useState(false);
    const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
    const [error, setError] = useState('');

    const known = useMemo(() => {
        const matches = knownMatcher(existing);
        return new Set((drafts ?? []).filter(d => saved.has(d.id) || matches(d)).map(d => d.id));
    }, [drafts, existing, saved]);

    const term = useDeferredValue(search.trim().toLowerCase());
    const visible = useMemo(() => {
        if (!term || !drafts) return drafts ?? [];
        const digits = phoneSearchNeedle(term);
        return drafts.filter(d => `${d.name} ${d.person} ${d.email}`.toLowerCase().includes(term)
            || (digits.length >= 3 && d.phones.some(p => p.includes(digits))));
    }, [drafts, term]);

    const choosable = visible.filter(d => !known.has(d.id));
    const chosen = (drafts ?? []).filter(d => picked.has(d.id) && !known.has(d.id));
    const allPicked = choosable.length > 0 && choosable.every(d => picked.has(d.id));

    const readFiles = async (files: File[]) => {
        if (!files.length) return;
        setError('');
        if (files.reduce((sum, f) => sum + f.size, 0) > MAX_BYTES) {
            setError('That file is too big to open here. Export fewer contacts at a time, or without photos.');
            return;
        }
        setReading(true);
        try {
            const texts = await Promise.all(files.map(async f => decodeVcardFile(await f.arrayBuffer())));
            const found = buildDrafts(texts.flatMap(parseVcards), kind);
            if (!found.drafts.length) { setError('No contacts were found in that file. Choose a contact file ending in .vcf.'); return; }
            setDrafts(found.drafts);
            setRepeats(found.repeats);
            setPicked(new Set());
            setSaved(new Set());
            setSearch('');
        } catch {
            setError('That file could not be read. Try exporting it again.');
        } finally {
            setReading(false);
        }
    };

    const toggle = (id: number) => setPicked(prev => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
    });

    const toggleAll = () => setPicked(prev => {
        const next = new Set(prev);
        choosable.forEach(d => (allPicked ? next.delete(d.id) : next.add(d.id)));
        return next;
    });

    const run = async () => {
        if (progress || !chosen.length) return;
        if (!navigator.onLine) { setError('You are offline. Connect to the internet, then import.'); return; }
        setError('');
        stop.current = false;
        setProgress({ done: 0, of: chosen.length });
        const result = await importContacts(kind, chosen, {
            post: (endpoint, body) => api.post(endpoint, body, { skipQueue: true }),
            onProgress: done => setProgress({ done, of: chosen.length }),
            shouldStop: () => stop.current,
        });
        setSaved(prev => new Set([...prev, ...result.saved]));
        setProgress(null);
        if (result.saved.length) {
            showToast(`${plural(result.saved.length, kind)} added.`, 'success');
            void onImported?.();
        }
        if (result.saved.length === chosen.length) { onClose(); return; }
        const left = chosen.length - result.saved.length;
        setError(result.message
            ? `${left} not added: ${result.message} They are still ticked, so you can try again.`
            : `Stopped. ${left} not added.`);
    };

    // Closing mid-import would hide a job that is still adding records.
    const close = () => { if (!progress) onClose(); };

    const footer = !drafts ? undefined : progress ? (
        <button type="button" className="ak-btn-ghost" onClick={() => { stop.current = true; }}>Stop</button>
    ) : (
        <button type="button" className="ak-btn" disabled={!chosen.length} onClick={run}>
            {chosen.length ? `Add ${plural(chosen.length, kind)}` : `Tick the contacts to add`}
        </button>
    );

    return (
        <Sheet
            title={`Import ${kind} from contacts`}
            subtitle={drafts
                ? `${drafts.length} contact${drafts.length === 1 ? '' : 's'} in the file${repeats ? `, ${repeats} repeated and left out` : ''}`
                : undefined}
            onClose={close}
            footer={footer}
        >
            <div className="ct-import">
                <input
                    ref={input} type="file" accept={ACCEPT} multiple hidden aria-label="Contact file"
                    onChange={e => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void readFiles(files); }}
                />
                {error && <Banner tone="bad" icon="error">{error}</Banner>}

                {!drafts ? (
                    <>
                        <button type="button" className="ct-drop" disabled={reading} onClick={() => input.current?.click()}>
                            <Icon name="upload_file" size={32} />
                            <b>{reading ? 'Reading contacts…' : 'Choose contact file'}</b>
                            <span>A .vcf file exported from phone or Google contacts</span>
                        </button>
                        <ol className="ct-how">
                            <li>On your phone, open <b>Contacts</b>.</li>
                            <li>Export or share the contacts, and save the .vcf file. On Android it is under Settings, on iPhone select the contacts and share them.</li>
                            <li>Choose that file here, then tick who to add.</li>
                        </ol>
                        <p className="ak-note" style={{ margin: 0 }}>Names, companies, numbers, emails and addresses are brought in. Photos and private notes are not.</p>
                    </>
                ) : progress ? (
                    <div role="status">
                        <p style={{ margin: '0 0 10px' }}>Adding {progress.done} of {progress.of}…</p>
                        <div className="ct-progress"><div style={{ width: `${(progress.done / progress.of) * 100}%` }} /></div>
                    </div>
                ) : (
                    <>
                        {drafts.length > 8 && (
                            <div className="ak-search">
                                <Icon name="search" size={18} />
                                <input className="ak-input" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search these contacts" aria-label="Search these contacts" />
                            </div>
                        )}
                        <div className="ct-pickbar">
                            <span>{known.size > 0 ? `${known.size} already saved` : `${chosen.length} ticked`}</span>
                            {choosable.length > 0 && (
                                <button type="button" className="ak-btn-ghost ak-btn-sm" onClick={toggleAll}>
                                    {allPicked ? 'Untick all' : `Tick all ${choosable.length}`}
                                </button>
                            )}
                        </div>
                        {visible.length === 0 ? <p className="ct-none">No contact matches “{search}”.</p> : (
                            <ul className="ct-list">
                                {visible.map(d => {
                                    const have = known.has(d.id);
                                    return (
                                        <li key={d.id} className="ct-row">
                                            <label className={`ct-pick${have ? ' is-known' : ''}`}>
                                                <input type="checkbox" checked={!have && picked.has(d.id)} disabled={have} onChange={() => toggle(d.id)} />
                                                <span className="ct-row__main">
                                                    <span className="ct-row__name">{d.name}</span>
                                                    <span className="ct-row__meta">
                                                        {[d.person, d.phones[0] || d.email || 'No number'].filter(Boolean).join(' · ')}
                                                    </span>
                                                </span>
                                                {have && <span className="ct-row__note">Already saved</span>}
                                            </label>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </>
                )}
            </div>
        </Sheet>
    );
};

export default ImportContactsSheet;
