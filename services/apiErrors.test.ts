import { describe, expect, it } from 'vitest';
import { messageForStatus, OFFLINE_MESSAGE, NetworkError, errorText, isNetworkError } from './apiErrorMessages';

/**
 * Most screens put `err.message` straight into a toast, so whatever this layer
 * produces is what a shopkeeper reads mid-queue. These tests pin the two
 * decisions that are easy to undo by accident.
 */

/** Nothing a person can act on should contain developer vocabulary. */
const JARGON = [
  'status', 'undefined', 'null', 'fetch', 'request failed',
  'exception', 'stack', 'constraint', '<html', '500',
];

const assertReadable = (msg: string) => {
  expect(msg.length).toBeGreaterThan(10);
  // Ends like a sentence, because it is shown as one.
  expect(msg.trim()).toMatch(/[.!]$/);
  for (const word of JARGON) {
    expect(msg.toLowerCase()).not.toContain(word);
  }
};

describe('messageForStatus', () => {
  it('prefers the server’s own message for a 4xx', () => {
    // These are written for the person reading them and are the most specific
    // thing we can show: "not enough stock" beats any generic we could invent.
    expect(messageForStatus(400, 'Not enough stock to sell 5 of these.'))
      .toBe('Not enough stock to sell 5 of these.');
    expect(messageForStatus(409, 'This sale has already been refunded.'))
      .toBe('This sale has already been refunded.');
  });

  it('ignores the server’s message for a 5xx', () => {
    // The 500 handlers say things like "Failed to load expenses" — accurate
    // about our failure, useless about their situation.
    const msg = messageForStatus(500, 'Failed to load expenses');
    expect(msg).not.toContain('Failed to load expenses');
    assertReadable(msg);
    // The question a shopkeeper actually has is whether to do it again.
    expect(msg.toLowerCase()).toContain('nothing was saved');
  });

  it('never shows a raw body, even when the server sent one', () => {
    assertReadable(messageForStatus(502, '<html><body>Bad Gateway</body></html>'));
    assertReadable(messageForStatus(500, 'ER_DUP_ENTRY: duplicate key value'));
  });

  it('relays what an outside service refused, on a 502', () => {
    // A 502 is not our failure — it is WhatsApp, the SMS network or the
    // payment gateway saying no, and only their reason says what to do.
    // Generic text here sent a shopkeeper to check their internet connection
    // over an expired token on the Meta dashboard.
    const meta = 'WhatsApp authentication failed: the access token has expired. '
      + 'Reconnect with a permanent System User token in WhatsApp, then Connect.';
    expect(messageForStatus(502, meta)).toBe(meta);
    expect(messageForStatus(502, 'Africa’s Talking rejected the request.'))
      .toBe('Africa’s Talking rejected the request.');
  });

  it('gives every common status something to do about it', () => {
    for (const status of [400, 403, 404, 408, 409, 413, 422, 429, 500, 502, 503, 504]) {
      assertReadable(messageForStatus(status));
    }
  });

  it('falls back readably for a status it has never seen', () => {
    assertReadable(messageForStatus(418));
    assertReadable(messageForStatus(599));
  });

  it('does not treat an empty or blank server message as a message', () => {
    expect(messageForStatus(404, '   ')).toBe(messageForStatus(404));
    expect(messageForStatus(404, undefined)).toBe(messageForStatus(404));
    expect(messageForStatus(404, 42 as unknown)).toBe(messageForStatus(404));
  });
});

describe('errorText', () => {
  it('keeps the specific message over the caller’s generic one', () => {
    // This is the whole point: "Not enough stock" beats "Failed to update".
    expect(errorText(new Error('Not enough stock to sell 5 of these.'), 'That could not be saved.'))
      .toBe('Not enough stock to sell 5 of these.');
  });

  it('falls back when there is nothing usable', () => {
    const fallback = 'That shipment could not be saved.';
    expect(errorText(undefined, fallback)).toBe(fallback);
    expect(errorText({}, fallback)).toBe(fallback);
    expect(errorText(new Error('   '), fallback)).toBe(fallback);
    expect(errorText({ message: 42 }, fallback)).toBe(fallback);
  });

  it('falls back when the message is plainly internal', () => {
    const fallback = 'That could not be saved.';
    // A bare runtime error, a serialised object or a stack frame is not a
    // sentence anyone can act on, however specific it is.
    expect(errorText(new TypeError('Cannot read properties of undefined'), fallback)).toBe(fallback);
    expect(errorText(new Error('{"code":"ER_DUP"}'), fallback)).toBe(fallback);
    expect(errorText(new Error('at handler (server.js:12)'), fallback)).toBe(fallback);
  });

  it('passes the offline message through, since it is written for a person', () => {
    expect(errorText(new NetworkError(), 'nope')).toBe(OFFLINE_MESSAGE);
  });
});

describe('NetworkError', () => {
  it('reads as a connection problem, not a browser error', () => {
    const err = new NetworkError();
    expect(err.message).toBe(OFFLINE_MESSAGE);
    assertReadable(err.message);
  });

  it('is identifiable by flag, not by its wording', () => {
    // The offline queue decides between retrying and dead-lettering on this.
    // Matching the words would mean rewording the message silently changed
    // retry behaviour — a queued sale dropped instead of replayed.
    const err = new NetworkError(new TypeError('Failed to fetch'));
    expect(err.isNetworkError).toBe(true);
    expect((err as { cause?: unknown }).cause).toBeInstanceOf(TypeError);
  });
});

describe('isNetworkError', () => {
  it('recognises a request that never reached the server', () => {
    expect(isNetworkError(new NetworkError())).toBe(true);
    expect(isNetworkError(new NetworkError(new TypeError('Failed to fetch')))).toBe(true);
  });

  it('does NOT recognise one by its wording — the bug this replaced', () => {
    // Every mutation in `api.ts` used to ask `message.includes('failed to
    // fetch')` to decide whether to queue the write. NetworkError's message is
    // written for the shopkeeper, so that test answered false for the one
    // error it existed to catch: the write was dropped and the person told to
    // try again. The two assertions below are the whole defect in two lines.
    const err = new NetworkError();
    expect(err.message.toLowerCase()).not.toContain('failed to fetch');
    expect(isNetworkError(err)).toBe(true);
  });

  it('still catches a raw Chrome TypeError from a bare fetch', () => {
    // Services that call fetch without going through `request` throw the
    // browser's own error, with no flag on it. Only Chrome's wording is
    // matched — Firefox says "NetworkError when attempting to fetch
    // resource", Safari says "Load failed" — so the string check is a
    // courtesy, not a contract. Anything that must be reliable goes through
    // `request`, which sets the flag.
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkError({ message: 'NetworkError when attempting to fetch resource.' })).toBe(false);
    expect(isNetworkError({ message: 'Load failed' })).toBe(false);
  });

  it('is false for a server that answered', () => {
    // A 400/409/500 reached the server. Queueing those would replay a write
    // the server has already refused.
    expect(isNetworkError(new Error('Not enough stock to sell 5 of these.'))).toBe(false);
    expect(isNetworkError(undefined)).toBe(false);
    expect(isNetworkError(null)).toBe(false);
    expect(isNetworkError({})).toBe(false);
    expect(isNetworkError({ message: 42 })).toBe(false);
    expect(isNetworkError({ isNetworkError: 'yes' })).toBe(false);
  });
});
