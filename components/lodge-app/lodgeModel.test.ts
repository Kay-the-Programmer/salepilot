import { describe, expect, it } from 'vitest';
import {
    addDays,
    chargeForStay,
    coversNight,
    describeDay,
    deskLists,
    nightsBetween,
    nightsInWindow,
    rangesOverlap,
    roomMetrics,
    roomStateOn,
    stayCartLine,
    stayLabel,
    summariseRooms,
    today,
    type LodgeBooking,
    type LodgeRoom,
} from './lodgeModel';

/**
 * Letting rooms is arithmetic on calendar days, and every way it goes wrong is
 * invisible until somebody is standing at the desk: a lodge that loses a night
 * at every changeover, an arrivals list that shows yesterday's, a bill for three
 * nights when the guest slept two. So the boundaries are what gets tested.
 */

const booking = (over: Partial<LodgeBooking> = {}): LodgeBooking => ({
    id: 'bkg-1',
    roomId: 'room-1',
    productId: 'prod-1',
    roomName: '101',
    guestName: 'Jane Mwale',
    checkIn: '2026-03-03',
    checkOut: '2026-03-05',
    rate: 450,
    status: 'reserved',
    ...over,
});

const room = (over: Partial<LodgeRoom> = {}): LodgeRoom => ({
    id: 'room-1',
    name: '101',
    roomType: 'Standard Room',
    productId: 'prod-1',
    rate: 450,
    status: 'active',
    ...over,
});

describe('nightsBetween — check-out is exclusive', () => {
    it('counts the nights slept, not the days touched', () => {
        // The 3rd and the 4th. Not three, not one.
        expect(nightsBetween('2026-03-03', '2026-03-05')).toBe(2);
        expect(nightsBetween('2026-03-03', '2026-03-04')).toBe(1);
    });

    it('crosses months and years', () => {
        expect(nightsBetween('2026-01-30', '2026-02-02')).toBe(3);
        expect(nightsBetween('2026-12-31', '2027-01-01')).toBe(1);
        // 2028 is a leap year: the 28th, the 29th.
        expect(nightsBetween('2028-02-28', '2028-03-01')).toBe(2);
    });

    it('refuses to produce a negative bill', () => {
        expect(nightsBetween('2026-03-05', '2026-03-03')).toBe(0);
        expect(nightsBetween('2026-03-03', '2026-03-03')).toBe(0);
        expect(nightsBetween('not a date', '2026-03-05')).toBe(0);
    });
});

describe('rangesOverlap — the same-day turnover must be legal', () => {
    it('lets a room be relet on the day it is vacated', () => {
        // This is the case a lodge hits every week. Getting it wrong costs a
        // sellable night at every changeover.
        expect(rangesOverlap('2026-03-03', '2026-03-05', '2026-03-05', '2026-03-07')).toBe(false);
        expect(rangesOverlap('2026-03-05', '2026-03-07', '2026-03-03', '2026-03-05')).toBe(false);
    });

    it('catches a genuine clash', () => {
        // Overlapping tail.
        expect(rangesOverlap('2026-03-03', '2026-03-06', '2026-03-05', '2026-03-08')).toBe(true);
        // One stay swallowing another.
        expect(rangesOverlap('2026-03-01', '2026-03-10', '2026-03-04', '2026-03-05')).toBe(true);
        // Identical stays.
        expect(rangesOverlap('2026-03-03', '2026-03-05', '2026-03-03', '2026-03-05')).toBe(true);
        // A single night inside another.
        expect(rangesOverlap('2026-03-03', '2026-03-05', '2026-03-04', '2026-03-05')).toBe(true);
    });

    it('leaves non-touching stays alone', () => {
        expect(rangesOverlap('2026-03-01', '2026-03-03', '2026-03-10', '2026-03-12')).toBe(false);
    });
});

describe('coversNight', () => {
    it('a guest leaving today is not in tonight', () => {
        const b = booking(); // 3rd → 5th
        expect(coversNight(b, '2026-03-03')).toBe(true);
        expect(coversNight(b, '2026-03-04')).toBe(true);
        expect(coversNight(b, '2026-03-05')).toBe(false);
        expect(coversNight(b, '2026-03-02')).toBe(false);
    });
});

describe('addDays', () => {
    it('steps whole days across month, year and leap boundaries', () => {
        expect(addDays('2026-03-03', 1)).toBe('2026-03-04');
        expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
        expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
        expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
        expect(addDays('2026-03-03', -3)).toBe('2026-02-28');
    });
});

describe('today', () => {
    it('is the local calendar day, not the UTC one', () => {
        // 1am on the 5th in a UTC+2 shop is still the 4th in ISO form, which
        // would show a receptionist yesterday's arrivals first thing.
        const localEarlyMorning = new Date(2026, 2, 5, 1, 0, 0);
        expect(today(localEarlyMorning)).toBe('2026-03-05');
    });
});

describe('nightsInWindow — occupancy across a period boundary', () => {
    it('splits a stay that spans the end of a month', () => {
        const b = booking({ checkIn: '2026-01-30', checkOut: '2026-02-03' }); // 4 nights
        // January window: the 30th and the 31st.
        expect(nightsInWindow(b, '2026-01-01', '2026-01-31')).toBe(2);
        // February window: the 1st and the 2nd.
        expect(nightsInWindow(b, '2026-02-01', '2026-02-28')).toBe(2);
    });

    it('counts nothing for a stay outside the window', () => {
        const b = booking({ checkIn: '2026-05-01', checkOut: '2026-05-03' });
        expect(nightsInWindow(b, '2026-03-01', '2026-03-31')).toBe(0);
    });

    it('counts a one-night stay on the last day of the window', () => {
        const b = booking({ checkIn: '2026-03-31', checkOut: '2026-04-01' });
        expect(nightsInWindow(b, '2026-03-01', '2026-03-31')).toBe(1);
    });
});

describe('roomStateOn', () => {
    it('tells apart free, arriving, occupied and out of service', () => {
        expect(roomStateOn(room(), '2026-03-03')).toBe('free');
        expect(roomStateOn(room({ status: 'out_of_service' }), '2026-03-03')).toBe('out_of_service');
        expect(roomStateOn(room({
            currentBookingId: 'bkg-1', currentStatus: 'checked_in',
        }), '2026-03-03')).toBe('occupied');
        // Booked for tonight but the guest has not walked in: not sellable, but
        // also not occupied — the room still has to be made up.
        expect(roomStateOn(room({
            currentBookingId: 'bkg-1', currentStatus: 'reserved', currentCheckIn: '2026-03-03',
        }), '2026-03-03')).toBe('arriving');
    });

    it('summarises a floor', () => {
        const rooms = [
            room({ id: 'a', name: '101' }),
            room({ id: 'b', name: '102', currentBookingId: 'x', currentStatus: 'checked_in' }),
            room({ id: 'c', name: '103', status: 'out_of_service' }),
        ];
        expect(summariseRooms(rooms, '2026-03-03')).toEqual({
            free: 1, occupied: 1, arriving: 0, out_of_service: 1,
        });
    });
});

describe('deskLists', () => {
    it('is the three lists a front desk works from', () => {
        const bookings = [
            booking({ id: 'arrive', status: 'reserved', checkIn: '2026-03-05', checkOut: '2026-03-07' }),
            booking({ id: 'inhouse', status: 'checked_in', checkIn: '2026-03-03', checkOut: '2026-03-09' }),
            booking({ id: 'leaving', status: 'checked_in', checkIn: '2026-03-01', checkOut: '2026-03-05' }),
            booking({ id: 'overdue', status: 'reserved', checkIn: '2026-03-02', checkOut: '2026-03-04' }),
            booking({ id: 'gone', status: 'checked_out', checkIn: '2026-02-01', checkOut: '2026-02-03' }),
        ];
        const lists = deskLists(bookings, '2026-03-05');
        expect(lists.arrivals.map(b => b.id)).toEqual(['arrive']);
        // Both checked-in stays are in house, including the one leaving today.
        expect(lists.inHouse.map(b => b.id)).toEqual(['inhouse', 'leaving']);
        expect(lists.departures.map(b => b.id)).toEqual(['leaving']);
        // A reservation whose day came and went with nobody arriving.
        expect(lists.overdue.map(b => b.id)).toEqual(['overdue']);
    });

    it('still lists a guest whose departure day has passed', () => {
        // An overstay is exactly when the desk most needs to see them.
        const bookings = [booking({ id: 'over', status: 'checked_in', checkOut: '2026-03-04' })];
        expect(deskLists(bookings, '2026-03-06').departures.map(b => b.id)).toEqual(['over']);
    });
});

describe('chargeForStay — the same tax engine as the till', () => {
    it('adds tax on top when prices exclude it', () => {
        const charge = chargeForStay(booking(), { taxRate: 16, pricesIncludeTax: false } as any);
        expect(charge.nights).toBe(2);
        expect(charge.subtotal).toBe(900);
        expect(charge.tax).toBe(144);
        expect(charge.total).toBe(1044);
    });

    it('extracts tax from the rate when prices include it', () => {
        // A lodge that advertises "K450 a night" means K450 at the desk.
        const charge = chargeForStay(booking(), { taxRate: 16, pricesIncludeTax: true } as any);
        expect(charge.total).toBe(900);
        expect(charge.subtotal).toBe(775.86);
        expect(charge.tax).toBe(124.14);
    });

    it('charges no tax on an exempt room', () => {
        const charge = chargeForStay(booking(), { taxRate: 16, pricesIncludeTax: false } as any, 'exempt');
        expect(charge.subtotal).toBe(900);
        expect(charge.tax).toBe(0);
        expect(charge.total).toBe(900);
    });

    it('charges the nights actually slept when a guest stays on', () => {
        const charge = chargeForStay(booking(), { taxRate: 0, pricesIncludeTax: false } as any, 'standard', 3);
        expect(charge.nights).toBe(3);
        expect(charge.total).toBe(1350);
    });

    it('survives a store with no tax configured', () => {
        const charge = chargeForStay(booking(), null);
        expect(charge.subtotal).toBe(900);
        expect(charge.tax).toBe(0);
        expect(charge.total).toBe(900);
    });
});

describe('stayCartLine', () => {
    it('is one line, quantity = nights', () => {
        // One line and not one per night: that is what the guest agreed to, and
        // it makes the product report read "room nights sold".
        expect(stayCartLine(booking(), 'Standard Room')).toEqual({
            productId: 'prod-1',
            name: 'Standard Room — 101',
            quantity: 2,
            price: 450,
        });
    });

    it('takes an override for an extended stay', () => {
        expect(stayCartLine(booking(), 'Standard Room', 3).quantity).toBe(3);
    });
});

describe('stayLabel', () => {
    it('reads on a receipt and fits the column', () => {
        expect(stayLabel(booking())).toBe('Room 101 · Jane Mwale');
        const long = stayLabel(booking({ guestName: 'A'.repeat(100) }));
        expect(long.length).toBeLessThanOrEqual(60);
    });
});

describe('roomMetrics', () => {
    it('works out occupancy, ADR and RevPAR', () => {
        // 6 rooms over 30 days = 180 sellable room-nights; 90 were slept.
        const m = roomMetrics({ roomRevenue: 40500, nightsCharged: 90, nightsStayed: 90, rooms: 6, days: 30 });
        expect(m.availableRoomNights).toBe(180);
        expect(m.occupancyPct).toBe(50);
        expect(m.adr).toBe(450);
        expect(m.revPar).toBe(225);
    });

    it('divides revenue by nights CHARGED, not nights stayed', () => {
        // A stay spanning the period end occupies nights it was not billed for
        // in this period. Mixing the two gives an average rate no room was sold
        // at, so ADR uses the charged figure.
        const m = roomMetrics({ roomRevenue: 900, nightsCharged: 2, nightsStayed: 5, rooms: 1, days: 10 });
        expect(m.adr).toBe(450);
        expect(m.occupancyPct).toBe(50);
    });

    it('shows zeroes rather than NaN for a lodge with no rooms yet', () => {
        const m = roomMetrics({ roomRevenue: 0, nightsCharged: 0, nightsStayed: 0, rooms: 0, days: 30 });
        expect(m.occupancyPct).toBe(0);
        expect(m.adr).toBe(0);
        expect(m.revPar).toBe(0);
    });

    it('cannot report more than full occupancy from bad data', () => {
        const m = roomMetrics({ roomRevenue: 0, nightsCharged: 0, nightsStayed: 10, rooms: 1, days: 10 });
        expect(m.occupancyPct).toBe(100);
    });
});

describe('describeDay — a date as a front desk says it', () => {
    const now = '2026-12-11';

    it('names the three days a desk actually talks about', () => {
        expect(describeDay('2026-12-11', now)).toBe('today');
        expect(describeDay('2026-12-12', now)).toBe('tomorrow');
        expect(describeDay('2026-12-10', now)).toBe('yesterday');
    });

    it('gives anything further off a short weekday and date', () => {
        // Not asserting the exact string: the format follows the machine's
        // locale. What matters is that it stopped being an ISO date.
        const out = describeDay('2026-12-20', now);
        expect(out).not.toBe('2026-12-20');
        expect(out).toMatch(/20/);
    });

    it('hands back anything that is not a calendar day untouched', () => {
        expect(describeDay('', now)).toBe('');
        expect(describeDay('not a date', now)).toBe('not a date');
    });

    it('cannot slip a day in a timezone behind UTC', () => {
        // Parsed at UTC noon, so a browser at UTC-6 still reads 20 December as
        // the 20th rather than the evening of the 19th.
        expect(describeDay('2026-12-20', now)).toMatch(/20/);
    });
});
