import React, { useState } from 'react';
import { QrOrderSettings, StoreSettings } from '../../types';
import { saveSettings } from '../../services/qrOrdering';
import { useToast } from '../../contexts/ToastContext';
import { QrCodeBoard } from '../qr-codes/QrCodeBoard';

/**
 * The code a guest scans to see the rooms and ask for a night.
 *
 * It lives in the Rooms app, not in the Menu app, for the plain reason that a
 * printed code is a black square: an owner holding two of them can only tell
 * which is which by where it came from. A lodge with no restaurant would also
 * never go looking inside a menu manager for the switch that makes its booking
 * code work — so that switch is here, worded for rooms, and separate from the
 * one that opens the kitchen to table orders.
 */
interface LodgeCodesProps {
    storeSettings: StoreSettings | null;
    canManage: boolean;
}

export const LodgeCodes: React.FC<LodgeCodesProps> = ({ storeSettings, canManage }) => {
    const { showToast } = useToast();
    const [settings, setSettings] = useState<QrOrderSettings | null>(null);
    const [saving, setSaving] = useState(false);

    const toggle = async () => {
        if (!settings || saving) return;
        const next = !settings.roomsEnabled;
        const previous = settings;
        setSettings({ ...settings, roomsEnabled: next });
        setSaving(true);
        try {
            const res = await saveSettings({ roomsEnabled: next });
            setSettings(res.settings);
        } catch (err: any) {
            setSettings(previous);
            showToast(err?.message || 'Could not save that.', 'error');
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            {/* Every other section of this app says what it is at the top of
                the page. This one opened mid-sentence — "Guests scan this to
                see your rooms…" — with nothing naming the screen, so somebody
                arriving from the rail had to infer where they were. */}
            <header className="ak-head">
                <div className="ak-head__text">
                    <h1 className="ak-head__title">Booking code</h1>
                    <p className="ak-head__sub">
                        Guests scan this to see your rooms, with photographs and prices, and ask for the
                        nights they want. The booking holds the room and lands in Bookings for you to
                        confirm.
                    </p>
                </div>
            </header>

            {settings && (
                <label className="lodge-switch">
                    <input
                        type="checkbox"
                        checked={settings.roomsEnabled}
                        disabled={!canManage || saving}
                        onChange={toggle}
                    />
                    <span>
                        <strong>Take bookings from a scan</strong>
                        <em>
                            {settings.roomsEnabled
                                ? 'On. A guest who scans can see the rooms and ask for a night.'
                                : 'Off. The code still prints, but it tells guests to ask at the desk.'}
                        </em>
                    </span>
                </label>
            )}

            <QrCodeBoard
                kind="rooms"
                venueName={storeSettings?.name || 'Our rooms'}
                logoUrl={storeSettings?.logoUrl}
                canManage={canManage}
                onSettings={setSettings}
            />
        </>
    );
};

export default LodgeCodes;
