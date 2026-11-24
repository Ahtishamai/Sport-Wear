/**
 * Who the shop may write to, and why.
 *
 * Pure functions over plain values wherever possible, so the rules that
 * decide whether somebody gets a marketing email can be read and tested
 * without a database or a mail server anywhere near them.
 *
 * The rules themselves are not arbitrary. A shop in the United States may
 * write to people it already has a business relationship with, provided
 * every message says who it is from, gives a real postal address, and offers
 * a way out that works. So the relationship is recorded against each
 * address, the way out is a link that cannot be guessed, and a refusal
 * outlives the row it came from.
 */

export type SubscriberSource = 'quote' | 'contact' | 'order' | 'payment' | 'manual';

export const SOURCE_LABEL: Record<SubscriberSource, string> = {
  quote: 'Asked for a quote',
  contact: 'Sent a message',
  order: 'Placed an order',
  payment: 'Paid an invoice',
  manual: 'Added by hand',
};

/** Addresses the shop writes from, which must never be written to. */
const NEVER_WRITE_TO = /^(no-?reply|postmaster|mailer-daemon|abuse|bounce)/i;

/**
 * Whether this is an address worth keeping.
 *
 * Deliberately forgiving about the shape and strict about the obvious
 * mistakes: the cost of dropping a real customer is worse than the cost of
 * one bounce, except where the address is plainly a robot's.
 */
export function usableEmail(raw: unknown): string | null {
  const email = String(raw ?? '').trim().toLowerCase();
  if (!email || email.length > 190) return null;
  if (!/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(email)) return null;
  if (NEVER_WRITE_TO.test(email.split('@')[0])) return null;
  return email;
}

export type Contact = {
  email: string;
  name: string;
  source: SubscriberSource;
  since: Date | null;
};

/**
 * One row per person, from however many times they have dealt with the shop.
 *
 * The earliest dealing wins the date, because that is when the relationship
 * began; the source that explains it best wins the label. Somebody who asked
 * for a quote and then ordered is a customer, not an enquiry, and the order
 * is the better answer to "why are you emailing me".
 */
const SOURCE_RANK: Record<SubscriberSource, number> = {
  order: 4,
  payment: 3,
  quote: 2,
  contact: 1,
  manual: 0,
};

export function mergeContacts(rows: Contact[]): Contact[] {
  const byEmail = new Map<string, Contact>();

  for (const row of rows) {
    const email = usableEmail(row.email);
    if (!email) continue;

    const found = byEmail.get(email);
    if (!found) {
      byEmail.set(email, { ...row, email });
      continue;
    }

    byEmail.set(email, {
      email,
      name: found.name || row.name,
      source: SOURCE_RANK[row.source] > SOURCE_RANK[found.source] ? row.source : found.source,
      since:
        found.since && row.since
          ? found.since < row.since
            ? found.since
            : row.since
          : (found.since ?? row.since),
    });
  }

  return [...byEmail.values()].sort((a, b) => a.email.localeCompare(b.email));
}

/** An unguessable id for an unsubscribe link or a tracking pixel. */
export function makeToken(bytes = 24): string {
  const out: string[] = [];
  const alphabet = 'abcdefghijkmnopqrstuvwxyz0123456789';
  // Not a password: it only has to be impossible to arrive at by counting.
  const random = globalThis.crypto?.getRandomValues?.(new Uint8Array(bytes));
  for (let i = 0; i < bytes; i++) {
    const n = random ? random[i] : Math.floor(Math.random() * 256);
    out.push(alphabet[n % alphabet.length]);
  }
  return out.join('');
}

export type AudienceFilter = { sources?: SubscriberSource[] };

/** Who a campaign goes to: subscribed, not suppressed, in a chosen source. */
export function audienceWhere(filter: AudienceFilter | null | undefined) {
  const sources = filter?.sources?.length ? filter.sources : undefined;
  return {
    status: 'SUBSCRIBED' as const,
    ...(sources ? { source: { in: sources } } : {}),
  };
}

/**
 * Why a campaign may not be sent yet, in words for whoever is about to.
 *
 * Checked in one place and used by both the screen and the endpoint, so the
 * button being enabled and the send being allowed cannot disagree.
 */
export function campaignProblem(c: {
  subject?: string | null;
  html?: string | null;
  fromEmail?: string | null;
  status?: string | null;
  recipients?: number;
}): string | null {
  if (!String(c.subject ?? '').trim()) return 'Give it a subject line first.';
  if (!String(c.html ?? '').trim()) return 'There is nothing in it yet.';
  if (!String(c.fromEmail ?? '').trim()) return 'Set the address it comes from.';
  if (c.status === 'SENDING') return 'It is already going out.';
  if (c.status === 'SENT') return 'It has already been sent.';
  if (c.recipients === 0) return 'Nobody on the list matches this audience.';
  return null;
}

/**
 * Words that get a message filtered, found before it is sent rather than
 * after.
 *
 * Not a spam score and not pretending to be one: a short list of the things
 * that most reliably cost a small sender its reputation, so somebody writing
 * at speed is told before five hundred people are.
 */
export type ContentWarning = { what: string; why: string };

export function contentWarnings(input: {
  subject: string;
  html: string;
  hasUnsubscribe: boolean;
  hasAddress: boolean;
}): ContentWarning[] {
  const out: ContentWarning[] = [];
  const subject = input.subject.trim();
  const text = input.html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

  if (!input.hasUnsubscribe) {
    out.push({
      what: 'No way to unsubscribe',
      why: 'Every marketing email must carry one, and without it this is the fastest way to be marked as spam.',
    });
  }
  if (!input.hasAddress) {
    out.push({
      what: 'No postal address',
      why: 'A marketing email has to say where the sender actually is.',
    });
  }
  if (subject.length > 70) {
    out.push({ what: 'Long subject line', why: 'A phone shows about forty characters of it.' });
  }
  if (subject && subject === subject.toUpperCase() && /[A-Z]{4,}/.test(subject)) {
    out.push({ what: 'Subject is all capitals', why: 'Filters read shouting as selling.' });
  }
  if ((subject.match(/[!$]/g) ?? []).length > 1) {
    out.push({ what: 'Exclamation marks in the subject', why: 'Two or more is a common filter trigger.' });
  }
  if (/\b(free|winner|guarantee|act now|limited time|click here|buy now)\b/i.test(subject)) {
    out.push({ what: 'Salesy words in the subject', why: 'These are the words filters were built to catch.' });
  }
  if (text.length < 120) {
    out.push({ what: 'Very little text', why: 'A mostly empty message with an image in it looks like spam.' });
  }

  const images = (input.html.match(/<img\b/gi) ?? []).length;
  if (images > 0 && text.length < images * 80) {
    out.push({
      what: 'Mostly pictures',
      why: 'A message that is all image and no words is filtered, and unreadable where images are blocked.',
    });
  }
  if (/<img\b[^>]*>/i.test(input.html) && !/<img\b[^>]*\balt=/i.test(input.html)) {
    out.push({ what: 'An image with no alt text', why: 'Many mail clients block images; alt text is what is left.' });
  }

  return out;
}
