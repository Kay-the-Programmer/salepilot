/**
 * What to tell someone when a request fails.
 *
 * Most screens surface `err.message` straight into a toast, so whatever this
 * produces is read by a shopkeeper mid-queue. It used to be the raw response
 * body — sometimes a stack trace, sometimes an HTML error page — or "Request
 * failed with status 500", which says what happened to the computer rather
 * than what has happened to their sale.
 *
 * Each message below says what went wrong AND what to do about it, because an
 * error a person cannot act on is just an interruption. Where it matters they
 * are told whether their work was saved, since that is the real question:
 * "do I ring this up again?"
 *
 * Kept apart from `api.ts` so it is pure: no transport, no IndexedDB, nothing
 * that needs a browser. That makes the wording directly testable.
 */

const STATUS_MESSAGE: Record<number, string> = {
  400: 'Some of those details weren’t right. Check what you entered and try again.',
  403: 'You don’t have permission to do that. Ask the shop owner to give you access.',
  404: 'We couldn’t find that — it may have been deleted. Refresh the page and try again.',
  408: 'That took too long. Check your connection and try again.',
  409: 'Someone else changed this while you were working on it. Refresh to see the latest, then try again.',
  413: 'That file is too big. Try a smaller one.',
  422: 'Some of those details weren’t right. Check what you entered and try again.',
  429: 'That was a lot of tries at once. Wait a minute, then try again.',
  500: 'Something went wrong on our side. Nothing was saved — please try again in a moment.',
  502: 'We couldn’t reach the server. Check your connection and try again.',
  503: 'The service is busy right now. Please try again in a moment.',
  504: 'The server took too long to answer. Check your connection and try again.',
};

/** Offline, DNS failure, server unreachable — the browser gives us "Failed to fetch". */
export const OFFLINE_MESSAGE = 'You appear to be offline. Check your connection and try again.';

/**
 * A request that never reached the server.
 *
 * Carries a flag rather than relying on the message text, because the message
 * is written for the shopkeeper and the offline queue needs to recognise these
 * to decide between retrying and dead-lettering. Matching on the words "failed
 * to fetch" would have made rewording this a silent change to retry behaviour
 * — a queued sale quietly dropped instead of replayed.
 */
export class NetworkError extends Error {
  readonly isNetworkError = true;
  constructor(cause?: unknown) {
    super(OFFLINE_MESSAGE);
    this.name = 'NetworkError';
    (this as { cause?: unknown }).cause = cause;
  }
}

/**
 * A raw body is never shown: it may be HTML, a stack trace or a database
 * error, none of which a shopkeeper can act on.
 *
 * A server message is used for 4xx only. Those say what was wrong with the
 * request — "This sale has already been refunded", "Not enough stock" — and
 * are the most specific, most useful thing we can show.
 *
 * A 5xx message is not. The server's 500 handlers say things like "Failed to
 * load expenses": accurate, but it describes our failure rather than their
 * situation, and offers nothing to do about it. For those the generic wins,
 * because the honest answer is the same every time — it is not your fault,
 * nothing was saved, try again.
 */
/**
 * Text that was plainly written for a person, not emitted by a machine.
 *
 * A bare `TypeError`, a stack frame, a JSON blob or anything with a tag in it
 * is a developer artefact: shown in a toast it is noise at best, and at worst
 * it leaks how the inside works. One sentence of ordinary prose is the bar.
 */
const isReadableProse = (text: string): boolean =>
  text.length <= 400
  && text.includes(' ')
  && !/^[A-Z]\w*Error\b|\bundefined\b|\bnull\b|^\{|^\[|\bat \w+ \(|<\/?\w/.test(text);

export const messageForStatus = (status: number, serverMessage?: unknown): string => {
  const fromServer = typeof serverMessage === 'string' ? serverMessage.trim() : '';
  // 502 is the exception to the 5xx rule above. It does not mean we broke: it
  // means a service we depend on refused, and the handlers that raise it —
  // WhatsApp, SMS, the payment gateway — relay what that service said, which
  // is the only thing that tells the shopkeeper what to do. Swallowing it
  // turned "WhatsApp authentication failed: the access token has expired —
  // reconnect with a permanent token" into "check your connection", sending
  // people to look at their router over a problem on the Meta dashboard.
  //
  // Only when it reads as prose, though: a 502 can also come from a proxy in
  // front of us, and that one answers in HTML.
  if (fromServer && (status < 500 || (status === 502 && isReadableProse(fromServer)))) return fromServer;
  return STATUS_MESSAGE[status]
    || (status >= 500
      ? STATUS_MESSAGE[500]
      : 'That didn’t work. Please try again.');
};

/**
 * What to put in a toast from a `catch`.
 *
 * Several screens did `catch { showToast('Failed to update status') }`,
 * throwing away the error. That was defensible when the error's message was
 * raw — but it no longer is, so discarding it now replaces "Not enough stock
 * to sell 5 of these" with "Failed to update", which is strictly less useful.
 *
 * The fallback is still worth passing: it names the thing being attempted, for
 * the case where something non-HTTP went wrong and the message is a developer
 * string from somewhere else in the stack.
 */
export const errorText = (err: unknown, fallback: string): string => {
  const msg = (err as { message?: unknown })?.message;
  if (typeof msg !== 'string') return fallback;
  const trimmed = msg.trim();
  if (!trimmed) return fallback;
  // A message that is clearly not written for a person — a bare type error, a
  // stack, a JSON blob — is worse than the caller's sentence.
  const looksInternal = /^[A-Z]\w*Error\b|\bundefined\b|\bnull\b|^\{|^\[|\bat \w+ \(/.test(trimmed);
  return looksInternal ? fallback : trimmed;
};

/**
 * Did this request never reach the server?
 *
 * Lives here, beside [NetworkError], because every caller that has to choose
 * between "queue this and replay it" and "tell them it failed" asks this
 * question, and getting it wrong loses a sale. It used to be answered in
 * `api.ts` by matching the words "failed to fetch" against `err.message` —
 * which stopped being true the moment [OFFLINE_MESSAGE] was written for the
 * shopkeeper instead. [NetworkError]'s own comment warned that this would
 * happen; six call sites in `api.ts` kept matching on the words anyway, and so
 * silently stopped queueing anything.
 *
 * The flag is the signal. The string check stays for anything that throws the
 * browser's own TypeError without passing through `request` — a bare `fetch`
 * in a service, say.
 */
export const isNetworkError = (e: unknown): boolean => {
  if ((e as { isNetworkError?: unknown })?.isNetworkError === true) return true;
  const msg = (e as { message?: unknown })?.message;
  return typeof msg === 'string' && msg.toLowerCase().includes('failed to fetch');
};
