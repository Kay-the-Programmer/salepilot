import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
    MenuError, MenuPayload, MemberMenuItem, MemberSelf,
    MemberRoom, MemberReward, MemberBooking, StayRange,
    bookRoom, cancelOrder, claimOrder, forgetMemberToken, forgetOrderTicket, isoDay, join,
    loadMenu, loadSelf, money, myBookings, orderStatus, readableDay, savedMemberToken,
    savedOrderTicket, saveMemberToken, saveOrderTicket, sendOrder,
} from '../../services/memberMenu';
import type { CustomerOrder, MemberOffer } from '../../types';
import PoweredBy from './PoweredBy';
import { memberNumber, renderMemberCard } from '../../utils/memberCardImage';
import { downloadDataUrl, fileSafe } from '../../utils/scanCardImage';
import './member-order.css';

/**
 * The page behind a table's QR code.
 *
 * Written for a stranger holding a phone in a dark bar, which sets every
 * decision on it:
 *
 *   - a stranger sees the MENU, immediately. Nothing is asked before the
 *     order: a form between a thirsty customer and the bar is a form that
 *     loses the order, and a venue would far rather serve an anonymous table
 *     than not serve it;
 *   - the details are asked ONCE, afterwards, while they are waiting anyway
 *     and have something to gain by answering — and may be declined. An order
 *     nobody claims is served just the same;
 *   - whatever they were doing survives the form: tapping Book and then
 *     joining books the room they tapped;
 *   - one tap adds an item. No quantity steppers in the list, no modal per
 *     dish: tap again for a second beer, and the bar at the bottom shows what
 *     that has come to;
 *   - the BIRTHDAY is three fields, not a date picker, and no year. A reward
 *     needs the date it falls on and nothing else;
 *   - after sending, the screen's only job is to answer "did that work?" —
 *     so it polls and says plainly where the order is.
 *
 * It has no login, no app shell and no dependency on the dashboard's state.
 * Prices, totals and offers are read from the server; nothing on this page is
 * trusted to compute what anyone owes.
 */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

/** Days in a month, with no year to go on: February gets 29 so a leap-day birthday can be entered. */
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * A glyph for a section of the menu.
 *
 * Read off the venue's own section NAME rather than stored anywhere: a shop
 * should not have to pick an icon for "Beers" to get a glass. Unknown words
 * get the neutral one, which is the common case and must look deliberate
 * rather than like a missing image.
 */
const SECTION_ICONS: Array<[RegExp, string]> = [
    [/beer|lager|draught|draft|cider|pint/i, 'sports_bar'],
    [/wine|champagne|bubbl|prosecco/i, 'wine_bar'],
    [/spirit|whisk|gin|vodka|rum|brandy|tequila|shot/i, 'liquor'],
    [/cocktail|mocktail|mixer/i, 'local_bar'],
    [/soft|juice|water|soda|minerals|drink|beverage|smoothie/i, 'local_drink'],
    [/coffee|tea|espresso|cappu|latte/i, 'local_cafe'],
    [/snack|chips|nuts|bite|starter|platter/i, 'tapas'],
    [/dessert|cake|ice ?cream|sweet|pudding/i, 'icecream'],
    [/breakfast|brunch|egg/i, 'egg_alt'],
    [/burger|grill|steak|chicken|meat|braai|nshima|main|lunch|dinner|food|kitchen/i, 'restaurant'],
    [/pizza/i, 'local_pizza'],
    [/room|suite|lodge|stay/i, 'bed'],
];

const sectionIcon = (name: string): string =>
    SECTION_ICONS.find(([pattern]) => pattern.test(name))?.[1] ?? 'restaurant_menu';

const STATUS_COPY: Record<CustomerOrder['status'], { title: string; body: string; tone: string }> = {
    pending: { title: 'Sent to the bar', tone: 'wait', body: 'Someone will pick it up in a moment.' },
    accepted: { title: 'They have your order', tone: 'good', body: 'It is being made. It goes on your bill for the table.' },
    fulfilled: { title: 'Settled — enjoy', tone: 'good', body: 'Paid and on your record. Points are on their way.' },
    rejected: { title: 'They could not take it', tone: 'bad', body: 'Speak to your server.' },
    cancelled: { title: 'Cancelled', tone: 'bad', body: 'Nothing was charged.' },
};

const MemberOrderPage: React.FC = () => {
    const { token: code = '' } = useParams<{ token: string }>();

    const [data, setData] = useState<MenuPayload | null>(null);
    const [member, setMember] = useState<MemberSelf | null>(null);
    const [points, setPoints] = useState<number | null>(null);
    const [offers, setOffers] = useState<MemberOffer[]>([]);
    /** Set when the number typed was already on file and staff have not confirmed this phone. */
    const [proofCode, setProofCode] = useState<string | null>(null);
    const [proofOpen, setProofOpen] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    const [memberToken, setMemberToken] = useState<string | null>(() => savedMemberToken(code));
    /** The ticket for the order this phone sent, when it sent it as a guest. */
    const [ticket, setTicket] = useState<{ orderId: string; token: string } | null>(() => savedOrderTicket(code));
    /** The "that was me" step, offered after an order and never before it. */
    const [claimOpen, setClaimOpen] = useState(false);
    /** Declined once — do not ask about this order again. */
    const [claimDeclined, setClaimDeclined] = useState(false);
    const [cart, setCart] = useState<Record<string, number>>({});
    const [cartOpen, setCartOpen] = useState(false);
    const [joinOpen, setJoinOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [order, setOrder] = useState<CustomerOrder | null>(null);

    // --- rooms ------------------------------------------------------------
    // The nights the list is answering for. Tonight by default, because that
    // is what somebody standing in reception with a phone means.
    const [stay, setStay] = useState<{ from: string; to: string }>(
        () => ({ from: isoDay(0), to: isoDay(1) }),
    );
    const [rooms, setRooms] = useState<MemberRoom[]>([]);
    const [picked, setPicked] = useState<MemberRoom | null>(null);
    const [bookings, setBookings] = useState<MemberBooking[]>([]);
    const [justBooked, setJustBooked] = useState<MemberBooking | null>(null);
    /** What to do the moment they finish joining — book the room they tapped. */
    const pendingRoom = useRef<MemberRoom | null>(null);

    // --- rewards ----------------------------------------------------------
    // Codes they hold, and the one they have only just earned. The second is
    // separate so the screen can make a moment of it.
    const [rewards, setRewards] = useState<MemberReward[]>([]);

    /**
     * Which section the customer is reading.
     *
     * A menu is long and a phone shows four inches of it. The strip of section
     * names along the top is the one navigation a paper menu does not need and
     * a phone cannot do without — but only if it says where you ARE, which is
     * what this is for.
     */
    const [here, setHere] = useState<string | null>(null);
    const sectionEls = useRef<Record<string, HTMLElement | null>>({});
    const chipEls = useRef<Record<string, HTMLButtonElement | null>>({});
    const [earned, setEarned] = useState<MemberReward | null>(null);

    const currency = data?.venue.currency || { symbol: 'K', code: 'ZMW', position: 'before' };
    const cash = useCallback((n: number) => money(n, currency), [currency.symbol, currency.position]);

    // --- loading ----------------------------------------------------------

    const refresh = useCallback(async () => {
        setLoading(true);
        try {
            const payload = await loadMenu(code, savedMemberToken(code), stay);
            setData(payload);
            setMember(payload.member);
            setPoints(payload.points ?? null);
            setProofCode(payload.proofCode ?? null);
            setOffers(payload.offers?.length ? payload.offers : payload.promotions || []);
            setRooms(payload.rooms || []);
            setRewards(payload.rewards || []);
            setLoadError(null);
            // A token the venue no longer recognises (a shop that reset, a
            // stale phone) must not leave the page in a half-signed-in state.
            if (!payload.member) {
                forgetMemberToken(code);
                setMemberToken(null);
            }
        } catch (err: any) {
            setLoadError(err?.message || 'Could not load this menu.');
        } finally {
            setLoading(false);
        }
    }, [code, stay.from, stay.to]);

    useEffect(() => { refresh(); }, [refresh]);

    // The stays this phone has asked for, so a guest coming back to the page
    // sees where their booking stands rather than an empty list of rooms.
    useEffect(() => {
        if (!memberToken) { setBookings([]); return; }
        let cancelled = false;
        myBookings(code, memberToken)
            .then(res => { if (!cancelled) setBookings(res.bookings || []); })
            .catch(() => { /* the rooms still work without it */ });
        return () => { cancelled = true; };
    }, [code, memberToken, justBooked?.id]);

    // Only while the code is on the screen: staff are typing it in, and the
    // points should turn up without the guest having to reload.
    useEffect(() => {
        if (!proofOpen || !proofCode || !memberToken) return;
        const timer = window.setInterval(() => {
            loadSelf(code, memberToken).then(res => { if (!res.proofCode) { setProofOpen(false); refresh(); } }).catch(() => { });
        }, 10000);
        return () => window.clearInterval(timer);
    }, [proofOpen, proofCode, code, memberToken, refresh]);

    // The last order this phone sent, so a refresh does not lose track of it.
    useEffect(() => {
        if (!memberToken) return;
        let cancelled = false;
        loadSelf(code, memberToken)
            .then(res => {
                if (cancelled) return;
                setPoints(res.points ?? null);
                setProofCode(res.proofCode ?? null);
                if (res.offers?.length) setOffers(res.offers);
                if (res.rewards) setRewards(res.rewards);
                const live = (res.orders || []).find(o => o.status === 'pending' || o.status === 'accepted');
                if (live) setOrder(live);
            })
            .catch(() => { /* the menu still works without it */ });
        return () => { cancelled = true; };
    }, [code, memberToken]);

    /**
     * While an order is live, ask every ten seconds.
     *
     * Ten rather than two: the only question on screen is "have they seen it",
     * and a venue's whole floor shares one wifi address — a page that polls
     * hard is how twenty tables between them trip a rate limit.
     */
    const pollRef = useRef<number | null>(null);
    useEffect(() => {
        if (pollRef.current) { window.clearInterval(pollRef.current); pollRef.current = null; }
        if (!order || !(memberToken || ticket)) return;
        if (order.status !== 'pending' && order.status !== 'accepted') return;

        pollRef.current = window.setInterval(() => {
            orderStatus(code, memberToken, order.id, ticket?.token)
                .then(res => setOrder(res.order))
                .catch(() => { /* a dropped poll is not worth a message */ });
        }, 10000);
        return () => { if (pollRef.current) window.clearInterval(pollRef.current); };
    }, [code, memberToken, ticket?.token, order?.id, order?.status]);

    /**
     * Follow the scroll.
     *
     * The active section is the LAST one whose heading has reached the sticky
     * strip — which is how a reader would describe where they are, and what an
     * IntersectionObserver gets wrong: with four inches of screen two sections
     * are usually both "visible", and the observer would keep marking the one
     * the reader has already finished.
     *
     * Read on a frame, so a fast flick costs one measurement per paint rather
     * than one per scroll event.
     */
    useEffect(() => {
        const sections = data?.menu || [];
        if (sections.length < 2) return;

        /** Whatever is actually doing the scrolling: the page, or a pane. */
        const scrollerOf = (node: HTMLElement | null): HTMLElement | null => {
            for (let el = node?.parentElement; el; el = el.parentElement) {
                const how = getComputedStyle(el).overflowY;
                if ((how === 'auto' || how === 'scroll') && el.scrollHeight > el.clientHeight) return el;
            }
            return (document.scrollingElement as HTMLElement) || null;
        };

        let frame = 0;
        const measure = () => {
            frame = 0;
            // 80px: the strip's own height plus a little, so a heading counts
            // as reached when it slides under the strip rather than before it.
            const line = 80;
            let active = sections[0].id;
            for (const section of sections) {
                const el = sectionEls.current[section.id];
                if (el && el.getBoundingClientRect().top <= line) active = section.id;
            }
            // At the very bottom the last section can never reach the line —
            // there is nothing left to scroll. Tapping the last chip would
            // then leave the one before it marked, which reads as a bug.
            const scroller = scrollerOf(sectionEls.current[sections[0].id]);
            if (scroller && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) {
                active = sections[sections.length - 1].id;
            }
            setHere(active);
        };
        const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(measure); };

        measure();
        // On the CAPTURE phase of document, not on window: inside the app
        // shell this page is laid out in a scrolling div, and a scroll event
        // on an element never reaches window. Capture catches it whichever
        // element is doing the scrolling, so the strip works both when the
        // page is the scroller and when a pane around it is.
        document.addEventListener('scroll', onScroll, { passive: true, capture: true });
        window.addEventListener('resize', onScroll, { passive: true });
        return () => {
            if (frame) window.cancelAnimationFrame(frame);
            document.removeEventListener('scroll', onScroll, true);
            window.removeEventListener('resize', onScroll);
        };
    }, [data, member]);

    // Keep the chip for the section being read inside the strip, so the strip
    // is never showing Starters while the customer reads Desserts.
    //
    // The strip is scrolled directly rather than with scrollIntoView, which
    // is free to scroll ancestors as well: tapping a chip then fought its own
    // jump, and the menu landed on the section after the one asked for.
    useEffect(() => {
        if (!here) return;
        const chip = chipEls.current[here];
        const strip = chip?.parentElement;
        if (!chip || !strip) return;
        strip.scrollTo({
            left: chip.offsetLeft - (strip.clientWidth - chip.clientWidth) / 2,
            behavior: 'smooth',
        });
    }, [here]);

    const jumpTo = (sectionId: string) => {
        setHere(sectionId);
        sectionEls.current[sectionId]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    // --- the cart ---------------------------------------------------------

    const items = useMemo(() => {
        const byId = new Map<string, MemberMenuItem>();
        for (const section of data?.menu || []) for (const item of section.items) byId.set(item.id, item);
        return byId;
    }, [data]);

    const lines = useMemo(
        () => Object.entries(cart)
            .map(([id, qty]) => ({ item: items.get(id), qty }))
            .filter((l): l is { item: MemberMenuItem; qty: number } => !!l.item && l.qty > 0),
        [cart, items],
    );
    const cartCount = lines.reduce((n, l) => n + l.qty, 0);
    const cartTotal = lines.reduce((sum, l) => sum + l.item.price * l.qty, 0);

    const add = (item: MemberMenuItem) => {
        if (!item.available) return;
        setCart(prev => ({ ...prev, [item.id]: (prev[item.id] || 0) + 1 }));
        setNotice(null);
    };
    const setQty = (id: string, qty: number) => {
        setCart(prev => {
            const next = { ...prev };
            if (qty <= 0) delete next[id]; else next[id] = qty;
            return next;
        });
    };

    const birthday = data?.birthdayOffer || offers.find(o => o.birthday) || null;
    const discountPct = birthday?.discountPercent || 0;
    const estimate = cartTotal - (cartTotal * discountPct) / 100;

    // --- sending ----------------------------------------------------------

    /**
     * Send the order — with or without a name on it.
     *
     * The ask comes after, once the order is away: that is the moment the
     * customer is waiting anyway, has seen that the thing works, and has
     * something to gain by saying who they are.
     */
    const send = async (tokenOverride?: string) => {
        const token = tokenOverride || memberToken;
        if (cartCount === 0) return;

        setBusy(true);
        setNotice(null);
        try {
            const res = await sendOrder(
                code, token,
                lines.map(l => ({ productId: l.item.id, quantity: l.qty })),
            );
            setOrder(res.order);
            setPoints(res.points ?? points);
            setCart({});
            setCartOpen(false);
            if (res.orderToken) {
                saveOrderTicket(code, res.order.id, res.orderToken);
                setTicket({ orderId: res.order.id, token: res.orderToken });
            }
            // Nothing opens by itself. A guest who has just ordered is
            // offered the points on a card under their order, and taps it if
            // they want them: a sheet thrown up over a confirmed order is a
            // form being imposed, which is the thing this page stopped doing.
        } catch (err: any) {
            if (err instanceof MenuError && err.code === 'MEMBER_UNKNOWN') {
                // A token this venue no longer knows. Drop it and send as a
                // guest rather than stopping the customer to re-register.
                forgetMemberToken(code);
                setMemberToken(null);
                setNotice('Sending that again…');
                await send(undefined);
                return;
            }
            setNotice(err?.message || 'Could not send that. Try again.');
        } finally {
            setBusy(false);
        }
    };

    /**
     * "That was me." The optional step, after the order.
     *
     * It joins them, puts them on the order the bar is already making, and
     * pays out that order's points — so the first thing a new member sees is
     * a balance that moved.
     */
    const doClaim = async (input: { name: string; phone: string; birthMonth: number | null; birthDay: number | null; optIn: boolean }) => {
        if (!ticket) { setClaimOpen(false); return; }
        setBusy(true);
        setNotice(null);
        try {
            const res = await claimOrder(code, ticket.orderId, ticket.token, input, memberToken);
            saveMemberToken(code, res.memberToken);
            setMemberToken(res.memberToken);
            setMember(res.member);
            setPoints(res.points ?? null);
            setProofCode(res.proofCode ?? null);
            if (res.offers?.length) setOffers(res.offers);
            if (res.rewards) setRewards(res.rewards);
            if (res.order) setOrder(res.order);
            setData(prev => (prev ? { ...prev, birthdayOffer: res.birthdayOffer ?? null, member: res.member } : prev));
            setClaimOpen(false);
            if (res.welcomeReward && res.welcomeReward.status === 'issued') setEarned(res.welcomeReward);
        } catch (err: any) {
            setNotice(err?.message || 'Could not save your details. Check the number and try again.');
        } finally {
            setBusy(false);
        }
    };

    const doJoin = async (input: { name: string; phone: string; birthMonth: number | null; birthDay: number | null; optIn: boolean }) => {
        setBusy(true);
        setNotice(null);
        try {
            const res = await join(code, input, memberToken);
            saveMemberToken(code, res.memberToken);
            setMemberToken(res.memberToken);
            setMember(res.member);
            setPoints(res.points ?? null);
            setProofCode(res.proofCode ?? null);
            if (res.offers?.length) setOffers(res.offers);
            if (res.rewards) setRewards(res.rewards);
            setData(prev => (prev ? { ...prev, birthdayOffer: res.birthdayOffer ?? null, member: res.member } : prev));
            setJoinOpen(false);
            // The thank-you. Shown once, as a card they can read and screenshot,
            // because a reward announced in a toast that fades is a reward
            // nobody can find again.
            if (res.welcomeReward && res.welcomeReward.status === 'issued') {
                setEarned(res.welcomeReward);
            }
            // Straight on to what they were doing. Making someone tap Send or
            // Book a second time, after they have just typed their details to
            // do exactly that, is a tap that exists only because of our
            // plumbing.
            const wanted = pendingRoom.current;
            pendingRoom.current = null;
            if (wanted) await doBook(wanted, res.memberToken);
            else if (cartCount > 0) await send(res.memberToken);
        } catch (err: any) {
            setNotice(err?.message || 'Could not sign you up. Check the number and try again.');
        } finally {
            setBusy(false);
        }
    };

    /**
     * Book the room they tapped.
     *
     * Not a member yet? The form comes up and the room is remembered, so
     * finishing it books the room rather than dropping them back on the list
     * wondering what happened.
     */
    const doBook = async (room: MemberRoom, tokenOverride?: string) => {
        const token = tokenOverride || memberToken;
        if (!token) {
            pendingRoom.current = room;
            setJoinOpen(true);
            return;
        }
        setBusy(true);
        setNotice(null);
        try {
            const res = await bookRoom(code, token, {
                roomId: room.id, checkIn: stay.from, checkOut: stay.to,
            });
            setJustBooked(res.booking);
            setPicked(null);
            // Somebody else may have taken another room while they decided.
            refresh();
        } catch (err: any) {
            if (err instanceof MenuError && (err.code === 'MEMBER_REQUIRED' || err.code === 'MEMBER_UNKNOWN')) {
                forgetMemberToken(code);
                setMemberToken(null);
                pendingRoom.current = room;
                setJoinOpen(true);
                setNotice('Pop your details in again and we will hold it for you.');
            } else {
                setNotice(err?.message || 'Could not book that room. Try again.');
                if (err instanceof MenuError && err.code === 'ROOM_TAKEN') refresh();
            }
        } finally {
            setBusy(false);
        }
    };

    const pullBack = async () => {
        if (!order || !(memberToken || ticket)) return;
        setBusy(true);
        try {
            const res = await cancelOrder(code, memberToken, order.id);
            setOrder(res.order);
        } catch (err: any) {
            setNotice(err?.message || 'Could not cancel that.');
        } finally {
            setBusy(false);
        }
    };

    /*
     * Their card.
     *
     * Drawn on their own phone the moment they ask for it: there is no card to
     * store, nothing to issue and nothing to revoke, and a member who joined a
     * minute ago gets theirs without waiting on anybody. Saving it is the
     * browser's own download, which on a phone lands in their photos.
     *
     * Declared HERE, with every other hook, and ABOVE the loading and error
     * screens below. React counts the hooks a component calls and they must be
     * the same every render; one declared past an early return is called only
     * on the renders that get past it, which is the whole component crashing
     * with "rendered more hooks than during the previous render" — and on this
     * page, that is a customer who scanned a sticker seeing nothing at all.
     */
    const [cardBusy, setCardBusy] = useState(false);

    // --- screens ----------------------------------------------------------

    if (loading && !data) {
        return (
            <div className="mord mord--center">
                <div className="mord-spinner" aria-label="Loading the menu" />
            </div>
        );
    }

    if (loadError && !data) {
        return (
            <div className="mord mord--center">
                <div className="mord-card mord-card--msg">
                    <h1 className="mord-h1">Menu unavailable</h1>
                    <p className="mord-muted">{loadError}</p>
                    <button type="button" className="mord-btn mord-btn--primary" onClick={refresh}>Try again</button>
                </div>
            </div>
        );
    }

    const venue = data!.venue;
    const live = order && (order.status === 'pending' || order.status === 'accepted');
    const isRooms = data!.kind === 'rooms';
    const nights = data!.stay?.nights ?? 1;
    const spendable = rewards.filter(r => r.status === 'issued');

    const saveCard = async () => {
        if (!member || cardBusy) return;
        setCardBusy(true);
        try {
            const png = await renderMemberCard({
                venueName: venue.name,
                logoUrl: venue.logoUrl || null,
                tagline: venue.tagline || null,
                memberName: member.name,
                memberNo: memberNumber(member.id),
                phone: member.phone || null,
                memberSince: member.memberSince || null,
                points: data!.showPoints ? points : null,
            });
            downloadDataUrl(png, `${fileSafe(venue.name)}-member-card.png`);
            setNotice('Saved to your pictures. Show it at the till next time.');
        } catch (err: any) {
            setNotice(err?.message || 'Could not make your card just now.');
        } finally {
            setCardBusy(false);
        }
    };

    const joinSheet = joinOpen && (
        <JoinSheet
            venueName={venue.name}
            birthdayPercent={data!.birthdayDiscountPercent}
            joinOffer={data!.joinOffer || null}
            forRoom={pendingRoom.current?.name || null}
            busy={busy}
            onClose={() => { pendingRoom.current = null; setJoinOpen(false); }}
            onJoin={doJoin}
        />
    );

    return (
        <div className="mord">
            {/* The venue's own board, in the venue's own colours. A customer
                who has just scanned a sticker needs to know in one glance that
                they are looking at THIS place's menu and not a form. */}
            <header className="mord-hero">
                <div className="mord-hero__row">
                    {venue.logoUrl
                        ? <img className="mord-logo" src={venue.logoUrl} alt="" />
                        : <span className="mord-logo mord-logo--text" aria-hidden="true">{venue.name.slice(0, 1)}</span>}
                    <div className="mord-hero__who">
                        <h1 className="mord-h1">{venue.name}</h1>
                        {venue.tagline && <p className="mord-hero__tag">{venue.tagline}</p>}
                    </div>
                    {member && (
                        <div className="mord-who">
                            <span className="mord-who__name">{member.name.split(' ')[0]}</span>
                            {data!.showPoints && points !== null && (
                                <span className="mord-who__points">{points} pts</span>
                            )}
                        </div>
                    )}
                </div>
                {/*
                  * The venue's own details, from its own settings: where they
                  * are sitting, who to call, and where this place is. A venue
                  * that filled its shop details in gets them here with nothing
                  * to do, and one that did not is simply not shown an empty
                  * row.
                  */}
                <div className="mord-hero__foot">
                    <span className="mord-hero__fact mord-hero__fact--table">
                        <span className="material-symbols-rounded" aria-hidden="true">table_restaurant</span>
                        {data!.table.label}
                    </span>
                    {venue.phone && (
                        <a className="mord-hero__fact" href={`tel:${venue.phone.replace(/[^+\d]/g, '')}`}>
                            <span className="material-symbols-rounded" aria-hidden="true">call</span>
                            {venue.phone}
                        </a>
                    )}
                    {venue.address && (
                        <span className="mord-hero__fact">
                            <span className="material-symbols-rounded" aria-hidden="true">location_on</span>
                            {venue.address}
                        </span>
                    )}
                    <span className="mord-hero__fact">
                        <span className="material-symbols-rounded" aria-hidden="true">
                            {isRooms ? 'bed' : 'qr_code_2'}
                        </span>
                        {isRooms ? 'Pick your nights, then your room' : 'Scan \u00b7 Order \u00b7 Enjoy'}
                    </span>
                </div>
            </header>

            {data!.welcomeMessage && <p className="mord-saying">{data!.welcomeMessage}</p>}

            {/*
              * Something to show for joining.
              *
              * Offered to members only, and after the venue's own welcome:
              * a stranger reading the menu is not asked to download anything.
              */}
            {member && proofCode && (
                <section className="mord-card mord-mcard">
                    <div className="mord-mcard__text" aria-live="polite">
                        <strong>{proofOpen ? `Show staff this code: ${proofCode}` : 'You have been here before'}</strong>
                        <span>
                            {proofOpen
                                ? 'Once they confirm it is you, your points and rewards appear here.'
                                : 'To keep your points private, staff confirm it is you the first time you use a phone.'}
                        </span>
                    </div>
                    {!proofOpen && (
                        <button type="button" className="mord-btn mord-btn--primary" onClick={() => setProofOpen(true)}>
                            See my points
                        </button>
                    )}
                </section>
            )}

            {member && !proofCode && (
                <section className="mord-card mord-mcard">
                    <div className="mord-mcard__text">
                        <strong>Your membership card</strong>
                        <span>
                            Save it to your pictures and show it at the till —
                            we will know it is you, and your points keep adding up.
                        </span>
                    </div>
                    <button
                        type="button"
                        className="mord-btn mord-btn--primary"
                        disabled={cardBusy}
                        onClick={saveCard}
                    >
                        <span className="material-symbols-rounded" aria-hidden="true">
                            {cardBusy ? 'hourglass_top' : 'download'}
                        </span>
                        {cardBusy ? 'Making it…' : 'Get my card'}
                    </button>
                </section>
            )}

            {/* Codes they are already holding. Shown where they will look for
                them: at the top, before they start spending. */}
            {spendable.length > 0 && (
                <ul className="mord-rewards">
                    {spendable.map(r => (
                        <li key={r.id} className="mord-reward">
                            <code className="mord-reward__code">{r.code}</code>
                            <span className="mord-reward__text">
                                <strong>{r.label}</strong>
                                {r.expiresAt && <em>Use it before {readableDay(r.expiresAt.slice(0, 10))}</em>}
                            </span>
                        </li>
                    ))}
                </ul>
            )}

            {/* What this member can actually use, birthday reward first.
                Somebody who has not joined yet is READING an offer they cannot
                have, so the way in sits on the offer itself rather than making
                them go looking for it. */}
            {offers.length > 0 && (
                <ul className="mord-offers">
                    {offers.map(offer => (
                        <li key={offer.id} className={`mord-offer${offer.birthday ? ' mord-offer--birthday' : ''}`}>
                            <span className="mord-offer__text">
                                <strong>{offer.title}</strong>
                                {offer.body && <span>{offer.body}</span>}
                            </span>
                            {!member && (
                                <button
                                    type="button"
                                    className="mord-offer__join"
                                    onClick={() => { pendingRoom.current = null; setJoinOpen(true); }}
                                >
                                    Join
                                </button>
                            )}
                        </li>
                    ))}
                </ul>
            )}

            {order && (
                <section className={`mord-status mord-status--${STATUS_COPY[order.status].tone}`} aria-live="polite">
                    <div>
                        <strong>{STATUS_COPY[order.status].title}</strong>
                        <p>{order.decidedReason || STATUS_COPY[order.status].body}</p>
                        <p className="mord-status__lines">
                            {order.items.map(i => `${i.quantity} × ${i.name}`).join(', ')}
                            {' · '}
                            {cash(order.estimatedTotal)}
                        </p>
                    </div>
                    {order.status === 'pending' && (
                        <button type="button" className="mord-btn mord-btn--ghost" disabled={busy} onClick={pullBack}>
                            Cancel
                        </button>
                    )}
                    {!live && (
                        <button
                            type="button"
                            className="mord-btn mord-btn--ghost"
                            onClick={() => { setOrder(null); forgetOrderTicket(code); setTicket(null); }}
                        >
                            Order again
                        </button>
                    )}
                </section>
            )}

            {/* Nothing is asked of a stranger BEFORE they order. The one
                ask comes after, and only if they turned it down there — a
                quiet line rather than a second interruption. */}
            {!member && ticket && order && !claimDeclined && (
                <button type="button" className="mord-join-pitch" onClick={() => setClaimOpen(true)}>
                    <span className="mord-join-pitch__badge">
                        {data!.joinOffer ? `${data!.joinOffer.percent}% off` : 'Points'}
                    </span>
                    <span className="mord-join-pitch__text">
                        <strong>Collect points for this order</strong>
                        <em>Only if you want to — name and number, nothing else.</em>
                    </span>
                </button>
            )}

            {notice && <p className="mord-notice" role="status">{notice}</p>}

            {/* A booking this phone has already made, answering the only
                question a guest has once they have tapped Book. */}
            {isRooms && (justBooked || bookings.some(b => b.status !== 'cancelled' && b.status !== 'finished')) && (
                <section className="mord-booked" aria-live="polite">
                    {(justBooked ? [justBooked] : bookings.filter(b => b.status !== 'cancelled' && b.status !== 'finished')).map(b => (
                        <div key={b.id} className="mord-booked__row">
                            <div>
                                <strong>
                                    {b.status === 'confirmed' ? 'Confirmed' : 'We have your booking'}
                                </strong>
                                <p>
                                    {b.roomName} · {readableDay(b.checkIn)} to {readableDay(b.checkOut)}
                                    {' · '}{b.nights} night{b.nights === 1 ? '' : 's'}
                                </p>
                                <p className="mord-booked__sum">
                                    {cash(b.estimatedTotal)}
                                    {b.status === 'confirmed' ? ' · see you then' : ' · we will confirm shortly'}
                                </p>
                            </div>
                        </div>
                    ))}
                </section>
            )}

            {/* The rooms. Pictures first — a guest is choosing between them. */}
            {isRooms ? (
                <>
                    <section className="mord-stay">
                        <label className="mord-stay__field">
                            <span>Arriving</span>
                            <input
                                type="date"
                                value={stay.from}
                                min={isoDay(0)}
                                onChange={e => {
                                    const from = e.target.value || isoDay(0);
                                    setStay(prev => ({ from, to: prev.to > from ? prev.to : isoDay(0) === from ? isoDay(1) : from }));
                                }}
                            />
                        </label>
                        <label className="mord-stay__field">
                            <span>Leaving</span>
                            <input
                                type="date"
                                value={stay.to}
                                min={stay.from}
                                onChange={e => setStay(prev => ({ ...prev, to: e.target.value || prev.to }))}
                            />
                        </label>
                        <span className="mord-stay__nights">{nights} night{nights === 1 ? '' : 's'}</span>
                    </section>

                    {rooms.length === 0 ? (
                        <div className="mord-card mord-card--msg">
                            <p className="mord-muted">No rooms listed yet. Give us a ring.</p>
                        </div>
                    ) : (
                        <ul className="mord-rooms">
                            {rooms.map(room => (
                                <li key={room.id} className={`mord-room${room.available ? '' : ' mord-room--gone'}`}>
                                    {room.images[0]
                                        ? (
                                            <img
                                                className="mord-room__pic"
                                                src={room.images[0]}
                                                alt=""
                                                loading="lazy"
                                                // A picture that will not load must not leave a
                                                // hole the height of a photograph. Blank the src
                                                // and the placeholder rule below takes over.
                                                onError={e => { e.currentTarget.classList.add('is-broken'); }}
                                            />
                                        )
                                        : <div className="mord-room__pic mord-room__pic--none" aria-hidden="true">🛏</div>}
                                    <div className="mord-room__body">
                                        <div className="mord-room__top">
                                            <h2 className="mord-room__name">{room.name}</h2>
                                            <span className="mord-room__rate">{cash(room.rate)}<em>/night</em></span>
                                        </div>
                                        <p className="mord-room__meta">
                                            {room.roomType}
                                            {room.capacity ? ` · sleeps ${room.capacity}` : ''}
                                        </p>
                                        {room.description && <p className="mord-room__desc">{room.description}</p>}
                                        <div className="mord-room__foot">
                                            <span className="mord-room__total">
                                                {cash(room.rate * nights)} for {nights} night{nights === 1 ? '' : 's'}
                                            </span>
                                            <button
                                                type="button"
                                                className="mord-btn mord-btn--primary"
                                                disabled={!room.available || busy}
                                                onClick={() => setPicked(room)}
                                            >
                                                {room.available ? 'Book' : 'Taken'}
                                            </button>
                                        </div>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            ) : data!.menu.length === 0 ? (
                <div className="mord-card mord-card--msg">
                    <p className="mord-muted">Nothing on the menu yet. Ask your server.</p>
                </div>
            ) : (
                <>
                    {/* The way around a long menu. Hidden for a single section,
                        where it would be a tab bar with one tab on it. */}
                    {data!.menu.length > 1 && (
                        <nav className="mord-chips" aria-label="Menu sections">
                            {data!.menu.map(section => (
                                <button
                                    key={section.id}
                                    type="button"
                                    ref={el => { chipEls.current[section.id] = el; }}
                                    className={`mord-chip${here === section.id ? ' is-on' : ''}`}
                                    aria-current={here === section.id ? 'true' : undefined}
                                    onClick={() => jumpTo(section.id)}
                                >
                                    <span className="material-symbols-rounded" aria-hidden="true">
                                        {sectionIcon(section.name)}
                                    </span>
                                    {section.name}
                                </button>
                            ))}
                        </nav>
                    )}

                    {data!.menu.map(section => (
                        <section
                            key={section.id}
                            className="mord-section"
                            data-section={section.id}
                            ref={el => { sectionEls.current[section.id] = el; }}
                        >
                            <div className="mord-section__head">
                                <h2 className="mord-h2">{section.name}</h2>
                                <span className="mord-section__count">
                                    {section.items.length} item{section.items.length === 1 ? '' : 's'}
                                </span>
                            </div>

                            <ul className="mord-dishes">
                                {section.items.map(item => {
                                    const qty = cart[item.id] || 0;
                                    return (
                                        <li
                                            key={item.id}
                                            className={`mord-dish${item.available ? '' : ' is-out'}${qty > 0 ? ' is-in' : ''}`}
                                        >
                                            {/* A photo sells the dish; an initial
                                                keeps the row from collapsing when
                                                there isn't one. */}
                                            {item.imageUrl
                                                ? <img className="mord-dish__pic" src={item.imageUrl} alt="" loading="lazy" decoding="async" />
                                                : <span className="mord-dish__pic mord-dish__pic--none" aria-hidden="true">
                                                    {item.name.slice(0, 1)}
                                                </span>}

                                            <div className="mord-dish__body">
                                                <h3 className="mord-dish__name">{item.name}</h3>
                                                {item.description && (
                                                    <p className="mord-dish__desc">{item.description}</p>
                                                )}
                                                <div className="mord-dish__foot">
                                                    <span className="mord-dish__price">{cash(item.price)}</span>

                                                    {!item.available ? (
                                                        <span className="mord-dish__out">Sold out</span>
                                                    ) : qty > 0 ? (
                                                        /* Once something is in the order, the
                                                           row becomes its own counter: changing
                                                           your mind about the second beer should
                                                           not mean opening the basket. */
                                                        <span className="mord-step" role="group" aria-label={`${item.name} — how many`}>
                                                            <button
                                                                type="button"
                                                                aria-label={`One less ${item.name}`}
                                                                onClick={() => setQty(item.id, qty - 1)}
                                                            >
                                                                &minus;
                                                            </button>
                                                            <b aria-live="polite">{qty}</b>
                                                            <button
                                                                type="button"
                                                                aria-label={`One more ${item.name}`}
                                                                onClick={() => setQty(item.id, qty + 1)}
                                                            >
                                                                +
                                                            </button>
                                                        </span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            className="mord-dish__add"
                                                            onClick={() => add(item)}
                                                            aria-label={`Add ${item.name}`}
                                                        >
                                                            Add
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    ))}
                </>
            )}

            <PoweredBy venuePhone={venue.phone} source={venue.name} />

            {/* One bar, always the same place: what you have, and the way on. */}
            {!isRooms && cartCount > 0 && (
                <div className="mord-bar">
                    <button type="button" className="mord-bar__btn" onClick={() => setCartOpen(true)}>
                        <span>{cartCount} item{cartCount === 1 ? '' : 's'}</span>
                        <span className="mord-bar__total">{cash(cartTotal)}</span>
                        <span className="mord-bar__go">Review</span>
                    </button>
                </div>
            )}

            {cartOpen && (
                <CartSheet
                    lines={lines}
                    cash={cash}
                    total={cartTotal}
                    estimate={estimate}
                    birthday={birthday}
                    busy={busy}
                    memberName={member?.name || null}
                    onClose={() => setCartOpen(false)}
                    onQty={setQty}
                    onSend={() => send()}
                />
            )}

            {picked && (
                <BookSheet
                    room={picked}
                    stay={data!.stay || { from: stay.from, to: stay.to, nights }}
                    cash={cash}
                    busy={busy}
                    memberName={member?.name || null}
                    onClose={() => setPicked(null)}
                    onBook={() => doBook(picked)}
                />
            )}

            {claimOpen && ticket && (
                <ClaimSheet
                    venueName={venue.name}
                    birthdayPercent={data!.birthdayDiscountPercent}
                    joinOffer={data!.joinOffer || null}
                    busy={busy}
                    onSkip={() => { setClaimOpen(false); setClaimDeclined(true); }}
                    onClaim={doClaim}
                />
            )}

            {earned && (
                <RewardSheet reward={earned} onClose={() => setEarned(null)} />
            )}

            {joinSheet}
        </div>
    );
};

// --- the cart ---------------------------------------------------------------

const CartSheet: React.FC<{
    lines: { item: MemberMenuItem; qty: number }[];
    cash: (n: number) => string;
    total: number;
    estimate: number;
    birthday: MemberOffer | null;
    busy: boolean;
    memberName: string | null;
    onClose: () => void;
    onQty: (id: string, qty: number) => void;
    onSend: () => void;
}> = ({ lines, cash, total, estimate, birthday, busy, memberName, onClose, onQty, onSend }) => (
    <div className="mord-sheet" role="dialog" aria-modal="true" aria-label="Your order">
        <div className="mord-sheet__scrim" onClick={onClose} />
        <div className="mord-sheet__panel">
            <div className="mord-sheet__head">
                <h2 className="mord-h2">Your order</h2>
                <button type="button" className="mord-x" onClick={onClose} aria-label="Close">×</button>
            </div>

            <ul className="mord-cart">
                {lines.map(({ item, qty }) => (
                    <li key={item.id} className="mord-cart__row">
                        <span className="mord-cart__name">{item.name}</span>
                        <span className="mord-step">
                            <button type="button" onClick={() => onQty(item.id, qty - 1)} aria-label={`One less ${item.name}`}>−</button>
                            <b>{qty}</b>
                            <button type="button" onClick={() => onQty(item.id, qty + 1)} aria-label={`One more ${item.name}`}>+</button>
                        </span>
                        <span className="mord-cart__price">{cash(item.price * qty)}</span>
                    </li>
                ))}
            </ul>

            <dl className="mord-sum">
                <div><dt>Menu total</dt><dd>{cash(total)}</dd></div>
                {birthday && (
                    <div className="mord-sum__offer">
                        <dt>{birthday.title}</dt>
                        <dd>−{cash(total - estimate)}</dd>
                    </div>
                )}
                <div className="mord-sum__due"><dt>Roughly</dt><dd>{cash(estimate)}</dd></div>
            </dl>
            <p className="mord-fine">
                An estimate. Your server confirms the bill at the till, where any tax and
                service are worked out.
                {memberName ? '' : ' No sign-up needed — we ask who you are afterwards, if you like.'}
            </p>

            <button type="button" className="mord-btn mord-btn--primary mord-btn--wide" disabled={busy} onClick={onSend}>
                {busy ? 'Sending…' : 'Send to the bar'}
            </button>
        </div>
    </div>
);

// --- becoming a member ------------------------------------------------------

const JoinSheet: React.FC<{
    venueName: string;
    birthdayPercent: number;
    /** The welcome reward, so the form says what filling it in is worth. */
    joinOffer: { percent: number; message?: string | null; validDays: number } | null;
    /** The room they tapped Book on, if that is what brought them here. */
    forRoom: string | null;
    busy: boolean;
    onClose: () => void;
    onJoin: (input: { name: string; phone: string; birthMonth: number | null; birthDay: number | null; optIn: boolean }) => void;
}> = ({ venueName, birthdayPercent, joinOffer, forRoom, busy, onClose, onJoin }) => {
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [month, setMonth] = useState<string>('');
    const [day, setDay] = useState<string>('');
    const [optIn, setOptIn] = useState(true);

    const ready = name.trim().length > 1 && phone.replace(/\D/g, '').length >= 7;
    const days = DAYS_IN_MONTH[Math.max(0, Number(month) - 1)] || 31;

    return (
        <div className="mord-sheet" role="dialog" aria-modal="true" aria-label={`Join ${venueName}`}>
            <div className="mord-sheet__scrim" onClick={onClose} />
            <div className="mord-sheet__panel">
                <div className="mord-sheet__head">
                    <h2 className="mord-h2">Join {venueName}</h2>
                    <button type="button" className="mord-x" onClick={onClose} aria-label="Close">×</button>
                </div>

                {forRoom && (
                    <p className="mord-sheet__for">
                        Just your name and number, and {forRoom} is yours.
                    </p>
                )}

                {joinOffer && (
                    <div className="mord-gift">
                        <span className="mord-gift__badge">{joinOffer.percent}% off</span>
                        <span>{joinOffer.message || 'Your welcome gift, for next time.'}</span>
                    </div>
                )}

                <p className="mord-muted mord-muted--tight">
                    Earn points every time you order here
                    {birthdayPercent > 0 ? `, and ${birthdayPercent}% off around your birthday` : ''}.
                </p>

                <label className="mord-field">
                    <span>Your name</span>
                    <input
                        value={name}
                        onChange={e => setName(e.target.value)}
                        autoComplete="name"
                        placeholder="Chanda Mwale"
                        autoFocus
                    />
                </label>

                <label className="mord-field">
                    <span>Phone number</span>
                    <input
                        value={phone}
                        onChange={e => setPhone(e.target.value)}
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="0977 123 456"
                    />
                </label>

                {/* Month and day, no year: that is all a birthday reward needs,
                    and a year is the question that makes people close the page. */}
                <div className="mord-field">
                    <span>Birthday</span>
                    <div className="mord-birthday">
                        <select value={month} onChange={e => { setMonth(e.target.value); setDay(''); }} aria-label="Birth month">
                            <option value="">Month</option>
                            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                        </select>
                        <select value={day} onChange={e => setDay(e.target.value)} disabled={!month} aria-label="Birth day">
                            <option value="">Day</option>
                            {Array.from({ length: days }, (_, i) => i + 1).map(d => (
                                <option key={d} value={d}>{d}</option>
                            ))}
                        </select>
                    </div>
                </div>

                <label className="mord-check">
                    <input type="checkbox" checked={optIn} onChange={e => setOptIn(e.target.checked)} />
                    <span>Text me about offers and specials</span>
                </label>

                <button
                    type="button"
                    className="mord-btn mord-btn--primary mord-btn--wide"
                    disabled={!ready || busy}
                    onClick={() => onJoin({
                        name: name.trim(),
                        phone: phone.trim(),
                        birthMonth: month ? Number(month) : null,
                        birthDay: day ? Number(day) : null,
                        optIn,
                    })}
                >
                    {busy ? 'One moment…' : forRoom ? `Join and book ${forRoom}` : 'Join and order'}
                </button>
                <p className="mord-fine">
                    Your details stay with {venueName} so they know who to thank. Nothing else.
                </p>
            </div>
        </div>
    );
};

/**
 * "That was me" — the one thing the venue asks, asked at the right moment.
 *
 * It comes up only AFTER the order is away, so nothing the customer wanted is
 * behind it, and Skip is a real button of the same size as the other one, not
 * a grey word in a corner. Two fields: a venue learns who its regulars are
 * from a name and a number, and every extra box costs it answers.
 *
 * The birthday is offered as an afterthought, folded away, because it is worth
 * something to the venue and nothing to a stranger standing at a bar.
 */
const ClaimSheet: React.FC<{
    venueName: string;
    birthdayPercent: number;
    joinOffer: { percent: number; message?: string | null; validDays: number } | null;
    busy: boolean;
    onSkip: () => void;
    onClaim: (input: { name: string; phone: string; birthMonth: number | null; birthDay: number | null; optIn: boolean }) => void;
}> = ({ venueName, birthdayPercent, joinOffer, busy, onSkip, onClaim }) => {
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [month, setMonth] = useState<string>('');
    const [day, setDay] = useState<string>('');
    const [optIn, setOptIn] = useState(true);

    const ready = name.trim().length > 1 && phone.replace(/\D/g, '').length >= 7;
    const days = DAYS_IN_MONTH[Math.max(0, Number(month) - 1)] || 31;

    return (
        <div className="mord-sheet" role="dialog" aria-modal="true" aria-label="Collect your points">
            <div className="mord-sheet__scrim" onClick={onSkip} />
            <div className="mord-sheet__panel">
                <div className="mord-sheet__head">
                    <h2 className="mord-h2">Order sent 🎉</h2>
                    <button type="button" className="mord-x" onClick={onSkip} aria-label="No thanks">×</button>
                </div>

                <p className="mord-muted mord-muted--tight">
                    It is with the bar. Want the points for it? Name and number, and {venueName} will
                    know you next time.
                </p>

                {joinOffer && (
                    <div className="mord-gift">
                        <span className="mord-gift__badge">{joinOffer.percent}% off</span>
                        <span>{joinOffer.message || 'Your welcome gift, for next time.'}</span>
                    </div>
                )}

                <label className="mord-field">
                    <span>Your name</span>
                    <input
                        value={name}
                        onChange={e => setName(e.target.value)}
                        autoComplete="name"
                        placeholder="Chanda Mwale"
                        autoFocus
                    />
                </label>

                <label className="mord-field">
                    <span>Phone number</span>
                    <input
                        value={phone}
                        onChange={e => setPhone(e.target.value)}
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="0977 123 456"
                    />
                </label>

                <details className="mord-more">
                    <summary>
                        Add your birthday
                        {birthdayPercent > 0 ? ` for ${birthdayPercent}% off around it` : ''}
                    </summary>
                    <div className="mord-birthday">
                        <select value={month} onChange={e => { setMonth(e.target.value); setDay(''); }} aria-label="Birth month">
                            <option value="">Month</option>
                            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                        </select>
                        <select value={day} onChange={e => setDay(e.target.value)} disabled={!month} aria-label="Birth day">
                            <option value="">Day</option>
                            {Array.from({ length: days }, (_, i) => i + 1).map(d => (
                                <option key={d} value={d}>{d}</option>
                            ))}
                        </select>
                    </div>
                </details>

                <label className="mord-check">
                    <input type="checkbox" checked={optIn} onChange={e => setOptIn(e.target.checked)} />
                    <span>Text me about offers and specials</span>
                </label>

                <button
                    type="button"
                    className="mord-btn mord-btn--primary mord-btn--wide"
                    disabled={!ready || busy}
                    onClick={() => onClaim({
                        name: name.trim(),
                        phone: phone.trim(),
                        birthMonth: month ? Number(month) : null,
                        birthDay: day ? Number(day) : null,
                        optIn,
                    })}
                >
                    {busy ? 'One moment…' : 'Collect my points'}
                </button>
                <button type="button" className="mord-btn mord-btn--ghost mord-btn--wide" onClick={onSkip}>
                    No thanks
                </button>
                <p className="mord-fine">
                    Your details stay with {venueName} so they know who to thank. Nothing else.
                </p>
            </div>
        </div>
    );
};

/**
 * Confirming a room: one screen, one number, one button.
 *
 * It repeats the three things a guest checks before committing — which room,
 * which nights, what it comes to — and says plainly that nothing is being
 * charged here. A booking page that looks like a payment page is a booking
 * page people abandon.
 */
const BookSheet: React.FC<{
    room: MemberRoom;
    stay: StayRange;
    cash: (n: number) => string;
    busy: boolean;
    memberName: string | null;
    onClose: () => void;
    onBook: () => void;
}> = ({ room, stay, cash, busy, memberName, onClose, onBook }) => (
    <div className="mord-sheet" role="dialog" aria-modal="true" aria-label={`Book ${room.name}`}>
        <div className="mord-sheet__scrim" onClick={onClose} />
        <div className="mord-sheet__panel">
            <div className="mord-sheet__head">
                <h2 className="mord-h2">{room.name}</h2>
                <button type="button" className="mord-x" onClick={onClose} aria-label="Close">×</button>
            </div>

            {room.images.length > 0 && (
                <div className="mord-gallery">
                    {room.images.slice(0, 4).map(src => (
                        <img key={src} className="mord-gallery__pic" src={src} alt="" loading="lazy" />
                    ))}
                </div>
            )}

            {room.description && <p className="mord-muted mord-muted--tight">{room.description}</p>}

            <dl className="mord-sum">
                <div><dt>Arriving</dt><dd>{readableDay(stay.from)}</dd></div>
                <div><dt>Leaving</dt><dd>{readableDay(stay.to)}</dd></div>
                <div><dt>{stay.nights} night{stay.nights === 1 ? '' : 's'} at {cash(room.rate)}</dt><dd>{cash(room.rate * stay.nights)}</dd></div>
            </dl>

            <p className="mord-muted mord-muted--tight">
                Nothing to pay now — you settle when you arrive.
                {memberName ? '' : ' We will ask for your name and number next.'}
            </p>

            <button
                type="button"
                className="mord-btn mord-btn--primary mord-btn--wide"
                disabled={busy}
                onClick={onBook}
            >
                {busy ? 'Holding it…' : `Book ${room.name}`}
            </button>
        </div>
    </div>
);

/**
 * The thank-you.
 *
 * Its own screen rather than a toast, because the code IS the reward: it has
 * to sit still long enough to be read, screenshotted, or written on a hand.
 */
const RewardSheet: React.FC<{ reward: MemberReward; onClose: () => void }> = ({ reward, onClose }) => (
    <div className="mord-sheet" role="dialog" aria-modal="true" aria-label="Your reward">
        <div className="mord-sheet__scrim" onClick={onClose} />
        <div className="mord-sheet__panel mord-sheet__panel--gift">
            <div className="mord-gift-hero">
                <span className="mord-gift-hero__pct">{reward.discountPercent}%</span>
                <span className="mord-gift-hero__off">off</span>
            </div>
            <h2 className="mord-h2 mord-center">You are in.</h2>
            <p className="mord-muted mord-center">
                {reward.message || reward.label}
            </p>

            <div className="mord-code">
                <span className="mord-code__label">Show this next time</span>
                <code className="mord-code__value">{reward.code}</code>
            </div>

            {reward.expiresAt && (
                <p className="mord-muted mord-center mord-muted--tight">
                    Good until {readableDay(reward.expiresAt.slice(0, 10))}
                </p>
            )}

            <button type="button" className="mord-btn mord-btn--primary mord-btn--wide" onClick={onClose}>
                Got it
            </button>
            <p className="mord-muted mord-center mord-muted--tight">
                It is saved on your rewards here too, so you will not lose it.
            </p>
        </div>
    </div>
);

export default MemberOrderPage;
