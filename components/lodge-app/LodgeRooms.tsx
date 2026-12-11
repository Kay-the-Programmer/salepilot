import React, { useMemo, useState } from 'react';
import { StoreSettings } from '../../types';
import { Icon } from '../crm/CrmBits';
import {
    Chip, Disclosure, EmptyState, Field, Figures, SearchBox, Sheet, SkeletonTiles, StepPicker, Toolbar,
} from '../standalone/AppKit';
import DayNav from './DayNav';
import {
    ROOM_STATE_LABEL,
    describeDay,
    lodgeMoney,
    addDays,
    roomStateOn,
    summariseRooms,
    today,
    type LodgeRoom,
    type RoomState,
} from './lodgeModel';
import type { BookingInput, RoomInput } from '../../services/lodge';

interface LodgeRoomsProps {
    rooms: LodgeRoom[];
    loading: boolean;
    storeSettings: StoreSettings | null;
    /** The night the floor is shown for. */
    date: string;
    onDateChange: (date: string) => void;
    canManageRooms: boolean;
    busy: boolean;
    onAddRoom: (input: RoomInput) => Promise<void>;
    onUpdateRoom: (id: string, input: Partial<RoomInput>) => Promise<void>;
    /** Upload pictures for a room; returns the room as it now stands. */
    onAddPhotos: (id: string, files: File[]) => Promise<LodgeRoom>;
    onRemovePhoto: (id: string, url: string) => Promise<LodgeRoom>;
    onBook: (input: BookingInput) => Promise<void>;
    /** Open the stay behind an occupied or reserved room. */
    onOpenBooking: (bookingId: string) => void;
    /** Check a guest in without opening the stay first. */
    onCheckIn: (bookingId: string) => void;
    /** Go straight to the check-out sheet from the tile. */
    onCheckOut: (bookingId: string) => void;
}

const STATE_ORDER: RoomState[] = ['free', 'arriving', 'occupied', 'out_of_service'];

const STATE_TONE: Record<RoomState, 'neutral' | 'info' | 'warn' | 'bad'> = {
    free: 'neutral',
    occupied: 'info',
    arriving: 'warn',
    out_of_service: 'bad',
};

/**
 * The floor: one tile per room, saying what it is doing on the chosen night.
 *
 * This is the screen a front desk leaves open all day, so it answers one
 * question first — what can I sell tonight — and every action starts from
 * tapping a room rather than from a menu. A free room opens the booking form
 * with its rate already in; an occupied one opens the stay; and the move a room
 * is actually waiting for sits on the tile itself, so checking a guest in is one
 * tap rather than three.
 */
export const LodgeRooms: React.FC<LodgeRoomsProps> = ({
    rooms, loading, storeSettings, date, onDateChange, canManageRooms, busy,
    onAddRoom, onUpdateRoom, onAddPhotos, onRemovePhoto, onBook, onOpenBooking, onCheckIn, onCheckOut,
}) => {
    const [adding, setAdding] = useState(false);
    const [editing, setEditing] = useState<LodgeRoom | null>(null);
    const [booking, setBooking] = useState<LodgeRoom | null>(null);
    const [saving, setSaving] = useState(false);

    /**
     * Which rooms the floor is showing, and the box for finding one by name.
     *
     * The counts used to be a sentence — "4 free · 2 arriving · 9 occupied" —
     * under the title. A sentence cannot be tapped, and a desk reading
     * "4 free" wants the four. So the counts became the filter, and a lodge
     * with thirty rooms got a search box, because scanning thirty tiles for
     * "214" is not how anybody finds a room.
     */
    const [only, setOnly] = useState<RoomState | 'all'>('all');
    const [search, setSearch] = useState('');

    const counts = useMemo(() => summariseRooms(rooms, date), [rooms, date]);
    const roomTypes = useMemo(
        () => Array.from(new Set(rooms.map(r => r.roomType))).sort(),
        [rooms],
    );

    // --- add / edit a room ------------------------------------------------

    const [roomForm, setRoomForm] = useState({
        name: '', roomType: '', rate: '', costPrice: '', capacity: '', note: '', description: '',
    });
    /**
     * The pictures on the room being edited.
     *
     * Their own state, not part of `roomForm`, because a photograph is saved
     * the moment it is picked rather than when Save is pressed: an owner who
     * adds three pictures and then changes their mind about the rate should
     * not lose the pictures, and an upload that waited for Save would be an
     * upload that failed silently on a bad connection.
     */
    const [photos, setPhotos] = useState<string[]>([]);
    const [photoBusy, setPhotoBusy] = useState(false);
    const [roomMore, setRoomMore] = useState(false);

    const openAdd = () => {
        // Prefill the type and rate from the last room added: a lodge adds six
        // identical rooms in a row, and retyping the rate six times is the
        // difference between setting this up and giving up on it.
        const last = rooms[rooms.length - 1];
        setRoomForm({
            name: '',
            roomType: last?.roomType || 'Standard Room',
            rate: last ? String(last.rate) : '',
            costPrice: '',
            capacity: '',
            note: '',
            description: '',
        });
        setPhotos([]);
        setRoomMore(false);
        setAdding(true);
    };

    const openEdit = (room: LodgeRoom) => {
        setRoomForm({
            name: room.name,
            roomType: room.roomType,
            rate: String(room.rate),
            costPrice: '',
            capacity: room.capacity ? String(room.capacity) : '',
            note: room.note || '',
            description: room.description || '',
        });
        setPhotos(room.imageUrls || []);
        setRoomMore(false);
        setEditing(room);
    };

    const roomPayload = (): RoomInput | null => {
        const name = roomForm.name.trim();
        const rate = Number.parseFloat(roomForm.rate);
        if (!name || !Number.isFinite(rate) || rate <= 0) return null;
        const capacity = Number.parseInt(roomForm.capacity, 10);
        const costPrice = Number.parseFloat(roomForm.costPrice);
        return {
            name,
            roomType: roomForm.roomType.trim() || 'Standard Room',
            rate,
            costPrice: Number.isFinite(costPrice) && costPrice >= 0 ? costPrice : undefined,
            capacity: Number.isFinite(capacity) && capacity > 0 ? capacity : null,
            note: roomForm.note.trim() || null,
            description: roomForm.description.trim() || null,
        };
    };

    const submitRoom = async () => {
        const payload = roomPayload();
        if (!payload || saving) return;
        setSaving(true);
        try {
            if (editing) {
                await onUpdateRoom(editing.id, payload);
                setEditing(null);
            } else {
                await onAddRoom(payload);
                // Stay open with the type and rate kept, name cleared: the next
                // room is almost always the one next door.
                setRoomForm(prev => ({ ...prev, name: '', note: '', description: '' }));
                setPhotos([]);
            }
        } finally {
            setSaving(false);
        }
    };

    /**
     * Add a picture to the room being edited.
     *
     * Only on a room that exists — a photograph has to belong to something,
     * and asking an owner to save first is clearer than holding files in the
     * browser and hoping the save goes through.
     */
    const addPhotos = async (files: FileList | null) => {
        if (!editing || !files || files.length === 0) return;
        const picked = Array.from(files).filter(f => f.type.startsWith('image/')).slice(0, 4);
        if (picked.length === 0) return;
        setPhotoBusy(true);
        try {
            const saved = await onAddPhotos(editing.id, picked);
            setPhotos(saved.imageUrls || []);
        } finally {
            setPhotoBusy(false);
        }
    };

    const dropPhoto = async (url: string) => {
        if (!editing) return;
        setPhotoBusy(true);
        try {
            const saved = await onRemovePhoto(editing.id, url);
            setPhotos(saved.imageUrls || []);
        } finally {
            setPhotoBusy(false);
        }
    };

    const retire = async (room: LodgeRoom) => {
        setSaving(true);
        try {
            await onUpdateRoom(room.id, { status: room.status === 'active' ? 'out_of_service' : 'active' });
            setEditing(null);
        } finally {
            setSaving(false);
        }
    };

    // --- book a room ------------------------------------------------------

    const [bookForm, setBookForm] = useState({ guestName: '', guestPhone: '', nights: 1, rate: '', note: '' });
    const [bookMore, setBookMore] = useState(false);

    const openBook = (room: LodgeRoom) => {
        setBookForm({ guestName: '', guestPhone: '', nights: 1, rate: String(room.rate), note: '' });
        setBookMore(false);
        setBooking(room);
    };

    const submitBooking = async () => {
        if (!booking || saving) return;
        const guestName = bookForm.guestName.trim();
        const nights = bookForm.nights;
        if (!guestName || nights < 1) return;
        const rate = Number.parseFloat(bookForm.rate);
        setSaving(true);
        try {
            await onBook({
                roomId: booking.id,
                guestName,
                guestPhone: bookForm.guestPhone.trim() || undefined,
                // Arriving on the night being looked at — which is why the day
                // nav matters: booking tomorrow means stepping to tomorrow.
                checkIn: date,
                // Nights in, dates out: nobody at a desk thinks in exclusive
                // departure dates, but that is what the server stores.
                checkOut: addDays(date, nights),
                rate: Number.isFinite(rate) && rate > 0 ? rate : undefined,
                note: bookForm.note.trim() || undefined,
            });
            setBooking(null);
        } finally {
            setSaving(false);
        }
    };

    const bookingRate = Number.parseFloat(bookForm.rate) || 0;

    // --- render -----------------------------------------------------------

    const sorted = useMemo(
        () => [...rooms].sort((a, b) => {
            const sa = STATE_ORDER.indexOf(roomStateOn(a, date));
            const sb = STATE_ORDER.indexOf(roomStateOn(b, date));
            if (sa !== sb) return sa - sb;
            return a.name.localeCompare(b.name, undefined, { numeric: true });
        }),
        [rooms, date],
    );

    /** The floor as it is being looked at: one state, or a name typed in. */
    const shown = useMemo(() => {
        const q = search.trim().toLowerCase();
        return sorted.filter(room => {
            if (only !== 'all' && roomStateOn(room, date) !== only) return false;
            if (!q) return true;
            return room.name.toLowerCase().includes(q)
                || room.roomType.toLowerCase().includes(q)
                || (room.currentGuestName || '').toLowerCase().includes(q);
        });
    }, [sorted, only, search, date]);

    /** A figure is a filter: tapping it again goes back to the whole floor. */
    const pick = (state: RoomState) => setOnly(prev => (prev === state ? 'all' : state));

    // A search box earns its place once the floor is longer than a glance.
    const bigFloor = rooms.length >= 10;

    return (
        <>
            <header className="ak-head">
                <div className="ak-head__text">
                    <h1 className="ak-head__title">Rooms</h1>
                    <p className="ak-head__sub">
                        {rooms.length === 0
                            ? 'No rooms yet'
                            : `${rooms.length} room${rooms.length === 1 ? '' : 's'}`
                              + (only === 'all' ? '' : ` · showing ${ROOM_STATE_LABEL[only].toLowerCase()}`)}
                    </p>
                </div>
                <div className="ak-head__actions">
                    {canManageRooms && rooms.length > 0 && (
                        <button type="button" className="ak-btn-ghost" onClick={openAdd}>
                            <Icon name="add" size={18} /> Add a room
                        </button>
                    )}
                </div>
            </header>

            {rooms.length > 0 && (
                <>
                    <Figures
                        items={[
                            {
                                label: 'Free tonight',
                                value: counts.free,
                                note: counts.free > 0 ? 'Still sellable' : 'Full house',
                                tone: counts.free > 0 ? 'good' : 'plain',
                                onClick: () => pick('free'),
                                active: only === 'free',
                            },
                            {
                                label: 'Arriving',
                                value: counts.arriving,
                                note: counts.arriving > 0 ? 'To check in' : 'Nobody due',
                                onClick: () => pick('arriving'),
                                active: only === 'arriving',
                            },
                            {
                                label: 'Occupied',
                                value: counts.occupied,
                                note: 'Guests in house',
                                onClick: () => pick('occupied'),
                                active: only === 'occupied',
                            },
                            // Only when there is one: a lodge with every room
                            // working does not need to be told so.
                            ...(counts.out_of_service > 0
                                ? [{
                                    label: 'Out of service',
                                    value: counts.out_of_service,
                                    note: 'Not sellable',
                                    tone: 'bad' as const,
                                    onClick: () => pick('out_of_service'),
                                    active: only === 'out_of_service',
                                }]
                                : []),
                        ]}
                    />

                    {/* The night being looked at, beside the way to find a room.
                        It used to sit in the header's action row, where on a
                        phone it wrapped under "Add a room" and read as a second
                        button. */}
                    <Toolbar>
                        <DayNav date={date} onChange={onDateChange} />
                        {bigFloor && (
                            <SearchBox
                                value={search}
                                onChange={setSearch}
                                placeholder="Room or guest"
                                className="ak-search--grow"
                            />
                        )}
                        {only !== 'all' && (
                            <button type="button" className="ak-seg" onClick={() => setOnly('all')}>
                                Show every room
                            </button>
                        )}
                    </Toolbar>
                </>
            )}

            {loading && rooms.length === 0 && <SkeletonTiles count={8} />}

            {!loading && rooms.length === 0 && (
                <EmptyState
                    icon="hotel"
                    title="No rooms yet"
                    body={'Add your first room and its nightly rate. Each kind of room becomes something you '
                        + 'can sell, so what the rooms earn turns up in your reports and your books alongside '
                        + 'everything else you sell.'}
                    action={canManageRooms ? (
                        <button type="button" className="ak-btn" onClick={openAdd}>
                            <Icon name="add" size={18} /> Add your first room
                        </button>
                    ) : undefined}
                />
            )}

            {rooms.length > 0 && shown.length === 0 && (
                <EmptyState
                    icon={search.trim() ? 'search_off' : 'filter_alt_off'}
                    title={search.trim() ? 'No room matches' : `Nothing ${ROOM_STATE_LABEL[only as RoomState].toLowerCase()}`}
                    body={search.trim()
                        ? `No room, type or guest matches “${search.trim()}”.`
                        : 'Every room is doing something else tonight.'}
                    action={(
                        <button
                            type="button"
                            className="ak-btn-ghost"
                            onClick={() => { setSearch(''); setOnly('all'); }}
                        >
                            Show every room
                        </button>
                    )}
                />
            )}

            {shown.length > 0 && (
                <div className="lodge-floor">
                    {shown.map(room => {
                        const state = roomStateOn(room, date);
                        const bookingId = room.currentBookingId;
                        // The one move this room is waiting for, if any. Only on
                        // today's floor: you cannot check a guest in tomorrow.
                        //
                        // Arriving wears the pay button, because that is where
                        // the guest pays; leaving is an ordinary one, because by
                        // then there is nothing left to take.
                        const quick = date !== today() || !bookingId
                            ? null
                            : state === 'arriving' && room.currentStatus === 'reserved'
                                ? { label: 'Check in', icon: 'login', pay: true, run: () => onCheckIn(bookingId) }
                                : state === 'occupied'
                                    ? { label: 'Check out', icon: 'logout', pay: false, run: () => onCheckOut(bookingId) }
                                    : null;
                        return (
                            <div key={room.id} className="lodge-room-slot">
                                <button
                                    type="button"
                                    className={`lodge-room is-${state}${quick ? ' has-quick' : ''}`}
                                    onClick={() => {
                                        if (bookingId) onOpenBooking(bookingId);
                                        else if (state === 'free') openBook(room);
                                        else if (canManageRooms) openEdit(room);
                                    }}
                                    onContextMenu={e => {
                                        if (!canManageRooms) return;
                                        e.preventDefault();
                                        openEdit(room);
                                    }}
                                >
                                    {/*
                                      * Three bands: what the room is called and
                                      * what it is doing, then who is in it, then
                                      * the rate.
                                      *
                                      * It used to be a flex column with the rate
                                      * positioned absolutely over 46px of
                                      * reserved bottom padding — so a long room
                                      * type pushed the guest's name into the
                                      * rate, and a tile with no quick action
                                      * still carried the hole where one would
                                      * have gone.
                                      */}
                                    <span className="lodge-room__top">
                                        <span className="lodge-room__name">{room.name}</span>
                                        <Chip tone={STATE_TONE[state]}>{ROOM_STATE_LABEL[state]}</Chip>
                                    </span>

                                    <span className="lodge-room__body">
                                        {room.currentGuestName
                                            ? (
                                                <>
                                                    <span className="lodge-room__guest">{room.currentGuestName}</span>
                                                    <span className="lodge-room__type">
                                                        {state === 'occupied'
                                                            ? `Leaves ${describeDay(room.currentCheckOut || '', date)}`
                                                            : `Arrives ${describeDay(room.currentCheckIn || '', date)}`}
                                                    </span>
                                                </>
                                            )
                                            : (
                                                <>
                                                    <span className="lodge-room__type">{room.roomType}</span>
                                                    {room.capacity
                                                        ? (
                                                            <span className="lodge-room__type">
                                                                Sleeps {room.capacity}
                                                            </span>
                                                        )
                                                        : null}
                                                </>
                                            )}
                                    </span>

                                    <span className="lodge-room__foot">
                                        <span className="lodge-room__rate">
                                            {lodgeMoney(room.rate, storeSettings)}
                                            <span className="lodge-room__per"> a night</span>
                                        </span>
                                    </span>
                                </button>

                                {canManageRooms && !quick && (
                                    <button
                                        type="button"
                                        className="lodge-room__edit"
                                        aria-label={`Change room ${room.name}`}
                                        title={`Change room ${room.name}`}
                                        onClick={() => openEdit(room)}
                                    >
                                        <Icon name="edit" size={16} />
                                    </button>
                                )}

                                {quick && (
                                    <button
                                        type="button"
                                        className={`lodge-room__quick${quick.pay ? ' is-pay' : ''}`}
                                        disabled={busy}
                                        onClick={quick.run}
                                    >
                                        <Icon name={quick.icon} size={14} /> {quick.label}
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {rooms.length > 0 && (
                <p className="ak-note" style={{ marginTop: 12 }}>
                    Tap a free room to book it, or a taken one to see the stay.
                    {date !== today() && ' You are looking at a future night — step back to today to check guests in.'}
                </p>
            )}

            {/* --- add / edit a room --- */}
            {(adding || editing) && (
                <Sheet
                    title={editing ? `Room ${editing.name}` : 'Add a room'}
                    subtitle={editing
                        ? 'A new rate applies to new bookings only — a stay already taken keeps its price.'
                        : 'Rooms of the same kind share a rate, and each kind becomes something you can sell.'}
                    onClose={() => { setAdding(false); setEditing(null); }}
                    footer={(
                        <>
                            {/* Why the button is off. Without it an owner who
                                typed a name and no rate had a dead button and
                                nothing on screen saying which box was empty. */}
                            {!roomPayload() && (
                                <p className="ak-note" style={{ textAlign: 'center', margin: 0 }}>
                                    {roomForm.name.trim() === ''
                                        ? 'Give the room a name or number.'
                                        : 'Give the room a nightly rate.'}
                                </p>
                            )}
                            <button
                                type="button"
                                className="ak-btn"
                                onClick={submitRoom}
                                disabled={saving || !roomPayload()}
                            >
                                {saving ? 'Saving…' : editing ? 'Save room' : 'Add room'}
                            </button>
                            {editing && (
                                <button type="button" className="ak-btn-ghost" onClick={() => retire(editing)} disabled={saving}>
                                    {editing.status === 'active' ? 'Mark out of service' : 'Put back in service'}
                                </button>
                            )}
                            {adding && !editing && (
                                <button
                                    type="button"
                                    className="ak-btn-ghost"
                                    onClick={() => setAdding(false)}
                                    disabled={saving}
                                >
                                    Done adding rooms
                                </button>
                            )}
                        </>
                    )}
                >
                    <div className="ak-form">
                        <Field label="Name or number">
                            <input
                                className="ak-input"
                                value={roomForm.name}
                                onChange={e => setRoomForm(p => ({ ...p, name: e.target.value }))}
                                placeholder="101"
                                autoFocus
                            />
                        </Field>
                        <Field label="Rate a night">
                            <input
                                className="ak-input ak-input--num"
                                type="number"
                                min={0}
                                step="0.01"
                                inputMode="decimal"
                                value={roomForm.rate}
                                onChange={e => setRoomForm(p => ({ ...p, rate: e.target.value }))}
                                placeholder="450"
                            />
                        </Field>
                        <Field label="Kind of room" wide>
                            <input
                                className="ak-input"
                                value={roomForm.roomType}
                                onChange={e => setRoomForm(p => ({ ...p, roomType: e.target.value }))}
                                placeholder="Standard Room"
                                list="lodge-room-types"
                            />
                            <datalist id="lodge-room-types">
                                {roomTypes.map(t => <option key={t} value={t} />)}
                            </datalist>
                        </Field>
                    </div>

                    {/* Photographs. A guest booking from a phone is choosing
                        between pictures, so this sits above the fold rather
                        than inside More details — but only once the room
                        exists, because a picture has to belong to something. */}
                    {editing ? (
                        <div className="lodge-photos">
                            <div className="lodge-photos__head">
                                <span className="lodge-photos__title">Pictures</span>
                                <span className="lodge-photos__count">{photos.length} of 6</span>
                            </div>
                            <div className="lodge-photos__strip">
                                {photos.map(url => (
                                    <div key={url} className="lodge-photo">
                                        <img src={url} alt="" />
                                        <button
                                            type="button"
                                            className="lodge-photo__x"
                                            aria-label="Remove this picture"
                                            disabled={photoBusy}
                                            onClick={() => dropPhoto(url)}
                                        >
                                            <Icon name="close" size={14} />
                                        </button>
                                    </div>
                                ))}
                                {photos.length < 6 && (
                                    <label className={`lodge-photo lodge-photo--add${photoBusy ? ' is-busy' : ''}`}>
                                        <Icon name="add_a_photo" size={20} />
                                        <span>{photoBusy ? 'Adding…' : 'Add'}</span>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            multiple
                                            className="sr-only"
                                            disabled={photoBusy}
                                            aria-label="Add pictures of this room"
                                            onChange={e => { const f = e.target.files; e.target.value = ''; addPhotos(f); }}
                                        />
                                    </label>
                                )}
                            </div>
                            <p className="ak-note">The first one is what a guest sees on the list.</p>
                        </div>
                    ) : (
                        <p className="ak-note" style={{ marginTop: 12 }}>
                            Add the room, then open it again to put pictures on it.
                        </p>
                    )}

                    <div style={{ marginTop: 12 }}>
                        <Disclosure
                            label={roomMore ? 'Fewer details' : 'More details'}
                            open={roomMore}
                            onToggle={() => setRoomMore(v => !v)}
                        >
                            <div className="ak-form" style={{ marginTop: 10 }}>
                                <Field label="Sleeps">
                                    <input
                                        className="ak-input ak-input--num"
                                        type="number"
                                        min={1}
                                        max={99}
                                        value={roomForm.capacity}
                                        onChange={e => setRoomForm(p => ({ ...p, capacity: e.target.value }))}
                                        placeholder="2"
                                    />
                                </Field>
                                <Field
                                    label="Cost to service a night"
                                    hint={'Leave blank and a room reads as all profit. Fill it in and your room '
                                        + 'margin accounts for linen, laundry and toiletries.'}
                                >
                                    <input
                                        className="ak-input ak-input--num"
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        inputMode="decimal"
                                        value={roomForm.costPrice}
                                        onChange={e => setRoomForm(p => ({ ...p, costPrice: e.target.value }))}
                                        placeholder="0.00"
                                    />
                                </Field>
                                <Field label="Note" wide hint="Your own reminder. Guests never see it.">
                                    <input
                                        className="ak-input"
                                        value={roomForm.note}
                                        onChange={e => setRoomForm(p => ({ ...p, note: e.target.value }))}
                                        placeholder="Ground floor, garden view"
                                    />
                                </Field>
                                <Field
                                    label="What guests read"
                                    wide
                                    hint="Shown under the room on the booking page a guest scans into."
                                >
                                    <input
                                        className="ak-input"
                                        maxLength={400}
                                        value={roomForm.description}
                                        onChange={e => setRoomForm(p => ({ ...p, description: e.target.value }))}
                                        placeholder="A view of the river and a veranda of your own."
                                    />
                                </Field>
                            </div>
                        </Disclosure>
                    </div>
                </Sheet>
            )}

            {/* --- book a room --- */}
            {booking && (
                <Sheet
                    title={`Book ${booking.name}`}
                    subtitle={`${booking.roomType} · arriving ${date === today() ? 'today' : date}`}
                    onClose={() => setBooking(null)}
                    footer={(
                        <>
                            <button
                                type="button"
                                className="ak-btn"
                                onClick={submitBooking}
                                disabled={saving || !bookForm.guestName.trim() || bookForm.nights < 1}
                            >
                                {saving
                                    ? 'Booking…'
                                    : `Book ${bookForm.nights} night${bookForm.nights === 1 ? '' : 's'}`
                                      + ` · ${lodgeMoney(bookingRate * bookForm.nights, storeSettings)}`}
                            </button>
                            <p className="ak-note" style={{ textAlign: 'center' }}>
                                {bookForm.guestName.trim() === ''
                                    ? 'Enter the guest’s name to take the booking.'
                                    : 'Nothing is charged now — the guest pays when they check in.'}
                            </p>
                        </>
                    )}
                >
                    <div className="ak-stack">
                        <Field label="Guest">
                            <input
                                className="ak-input"
                                value={bookForm.guestName}
                                onChange={e => setBookForm(p => ({ ...p, guestName: e.target.value }))}
                                placeholder="Jane Mwale"
                                autoFocus
                            />
                        </Field>

                        <Field
                            label="Nights"
                            hint={`Leaves ${addDays(date, bookForm.nights)}`}
                        >
                            <StepPicker
                                ariaLabel="Nights"
                                value={bookForm.nights}
                                onChange={n => setBookForm(p => ({ ...p, nights: n }))}
                            />
                        </Field>
                    </div>

                    {/* No bill block here: the button already reads
                        "Book 3 nights · K1,350.00", and saying it twice on a
                        sheet this short is noise, not reassurance. */}
                    <div style={{ marginTop: 14 }}>
                        <Disclosure
                            label={bookMore ? 'Fewer details' : 'Phone, rate or a note'}
                            open={bookMore}
                            onToggle={() => setBookMore(v => !v)}
                        >
                            <div className="ak-form" style={{ marginTop: 10 }}>
                                <Field label="Phone">
                                    <input
                                        className="ak-input"
                                        type="tel"
                                        value={bookForm.guestPhone}
                                        onChange={e => setBookForm(p => ({ ...p, guestPhone: e.target.value }))}
                                        placeholder="097…"
                                    />
                                </Field>
                                <Field label="Rate a night" hint="Only for this stay">
                                    <input
                                        className="ak-input ak-input--num"
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        inputMode="decimal"
                                        value={bookForm.rate}
                                        onChange={e => setBookForm(p => ({ ...p, rate: e.target.value }))}
                                    />
                                </Field>
                                <Field label="Note" wide>
                                    <input
                                        className="ak-input"
                                        value={bookForm.note}
                                        onChange={e => setBookForm(p => ({ ...p, note: e.target.value }))}
                                        placeholder="Arriving late, airport pickup"
                                    />
                                </Field>
                            </div>
                        </Disclosure>
                    </div>
                </Sheet>
            )}
        </>
    );
};

export default LodgeRooms;
