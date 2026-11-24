import 'server-only';
import { prisma } from './db';
import { getSettings } from './settings';
import { siteBase } from './seo';
import { sendMail } from './mail';
import {
  makeToken,
  mergeContacts,
  usableEmail,
  type Contact,
  type SubscriberSource,
} from './newsletter';
import { renderEmail, renderText, type BrandBits, type EmailBlock } from './newsletter-render';

/**
 * The newsletter's dealings with the database and the mail server.
 *
 * Kept apart from the rules in newsletter.ts, which stay testable without
 * either. Everything here assumes the five tables exist; `tablesReady` is how
 * a screen finds out before it promises anything.
 */

/**
 * Whether the migration has been run.
 *
 * Asked rather than assumed, because the screens have to say "run this one
 * file" instead of showing a stack trace to whoever opened them.
 */
export async function tablesReady(): Promise<boolean> {
  try {
    await prisma.subscriber.count();
    return true;
  } catch {
    return false;
  }
}

/**
 * Everybody the shop has dealt with, from wherever they dealt with it.
 *
 * Read rather than written: this is what the import screen shows before
 * anybody agrees to it.
 */
export async function gatherContacts(): Promise<Contact[]> {
  const pick = <T>(rows: T[], source: SubscriberSource, email: (r: T) => unknown, name: (r: T) => unknown, at: (r: T) => Date | null): Contact[] =>
    rows.map((r) => ({
      email: String(email(r) ?? ''),
      name: String(name(r) ?? '').trim().slice(0, 120),
      source,
      since: at(r),
    }));

  const [quotes, contacts, storeOrders, shopOrders, payments] = await Promise.all([
    prisma.quoteRequest.findMany({ select: { email: true, name: true, createdAt: true } }),
    prisma.contactMessage.findMany({ select: { email: true, name: true, createdAt: true } }),
    prisma.storeOrder.findMany({ select: { email: true, customerName: true, createdAt: true } }),
    prisma.shopOrder.findMany({ select: { email: true, customerName: true, createdAt: true } }),
    prisma.invoicePayment.findMany({ select: { email: true, customerName: true, createdAt: true } }),
  ]);

  return mergeContacts([
    ...pick(quotes, 'quote', (r) => r.email, (r) => r.name, (r) => r.createdAt),
    ...pick(contacts, 'contact', (r) => r.email, (r) => r.name, (r) => r.createdAt),
    ...pick(storeOrders, 'order', (r) => r.email, (r) => r.customerName, (r) => r.createdAt),
    ...pick(shopOrders, 'order', (r) => r.email, (r) => r.customerName, (r) => r.createdAt),
    ...pick(payments, 'payment', (r) => r.email, (r) => r.customerName, (r) => r.createdAt),
  ]);
}

export type ImportResult = { added: number; updated: number; suppressed: number; total: number };

/**
 * Writes the gathered contacts into the subscriber list.
 *
 * Somebody who has already said no is counted and skipped, never revived:
 * re-importing from a later order must not undo an unsubscribe, which is the
 * single easiest way for a shop to earn a complaint.
 *
 * An existing row has its name and source refreshed but never its status, so
 * running this twice is safe and running it monthly is the intended use.
 */
export async function importContacts(): Promise<ImportResult> {
  const contacts = await gatherContacts();
  const suppressed = new Set(
    (await prisma.suppression.findMany({ select: { email: true } })).map((s) => s.email)
  );

  let added = 0;
  let updated = 0;
  let skipped = 0;

  for (const c of contacts) {
    if (suppressed.has(c.email)) {
      skipped++;
      continue;
    }
    const existing = await prisma.subscriber.findUnique({
      where: { email: c.email },
      select: { id: true, name: true },
    });

    if (existing) {
      await prisma.subscriber.update({
        where: { id: existing.id },
        data: { name: existing.name || c.name, source: c.source, since: c.since ?? undefined },
      });
      updated++;
    } else {
      await prisma.subscriber.create({
        data: {
          email: c.email,
          name: c.name,
          source: c.source,
          since: c.since,
          token: makeToken(),
          status: 'SUBSCRIBED',
        },
      });
      added++;
    }
  }

  return { added, updated, suppressed: skipped, total: contacts.length };
}

/**
 * Takes somebody off the list and keeps them off it.
 *
 * Both halves matter. The row records that they are gone; the suppression
 * records that they are to stay gone even if an order puts their address
 * back in front of the importer next month.
 */
export async function unsubscribe(token: string, reason = 'unsubscribed'): Promise<string | null> {
  const subscriber = await prisma.subscriber.findUnique({
    where: { token },
    select: { id: true, email: true },
  });
  if (!subscriber) return null;

  await prisma.subscriber.update({
    where: { id: subscriber.id },
    data: { status: 'UNSUBSCRIBED', unsubscribedAt: new Date() },
  });
  await prisma.suppression.upsert({
    where: { email: subscriber.email },
    update: { reason },
    create: { email: subscriber.email, reason },
  });

  return subscriber.email;
}

/** Puts somebody back, which only they may ask for. */
export async function resubscribe(token: string): Promise<string | null> {
  const subscriber = await prisma.subscriber.findUnique({
    where: { token },
    select: { id: true, email: true },
  });
  if (!subscriber) return null;

  await prisma.subscriber.update({
    where: { id: subscriber.id },
    data: { status: 'SUBSCRIBED', unsubscribedAt: null },
  });
  await prisma.suppression.deleteMany({ where: { email: subscriber.email } });
  return subscriber.email;
}

/** The shop's own details, as every message prints them. */
export async function brandBits(unsubscribeUrl: string): Promise<BrandBits> {
  const s = await getSettings();
  const base = siteBase();
  const logo = s.logoDark?.trim();
  return {
    siteName: s.siteName,
    logoUrl: logo ? (logo.startsWith('http') ? logo : base + logo) : null,
    address: s.address || null,
    phone: s.phone || null,
    siteUrl: base,
    unsubscribeUrl,
  };
}

/**
 * The message for one person: their own way out, and their own pixel.
 *
 * Rendered per recipient rather than once, because the unsubscribe link has
 * to be theirs. Everything else is the same, so the campaign's stored HTML
 * is used when there is no token to weave in — a preview, or a test send.
 */
export async function renderFor(
  blocks: EmailBlock[],
  preheader: string,
  opts: { unsubscribeToken?: string; sendToken?: string } = {}
) {
  const base = siteBase();
  const unsubscribeUrl = opts.unsubscribeToken
    ? `${base}/unsubscribe/${opts.unsubscribeToken}`
    : `${base}/unsubscribe/preview`;
  const brand = await brandBits(unsubscribeUrl);

  let html = renderEmail(blocks, brand, preheader);
  const text = renderText(blocks, brand);

  if (opts.sendToken) {
    html = addTracking(html, base, opts.sendToken);
  }
  return { html, text, unsubscribeUrl };
}

/**
 * Adds the open pixel and rewrites links so a click can be counted.
 *
 * Only real http links are rewritten, and the unsubscribe link is left
 * alone: putting a redirect in front of the way out is how a way out stops
 * working, and it is the one link that must never fail.
 */
export function addTracking(html: string, base: string, sendToken: string): string {
  const rewritten = html.replace(/href="(https?:\/\/[^"]+)"/gi, (whole, url: string) => {
    if (url.includes('/unsubscribe/')) return whole;
    return `href="${base}/api/n/c/${sendToken}?u=${encodeURIComponent(url)}"`;
  });

  const pixel = `<img src="${base}/api/n/o/${sendToken}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;" />`;
  return rewritten.replace('</body>', pixel + '</body>');
}

/**
 * Sends one message, with the headers that mark it as what it is.
 *
 * List-Unsubscribe is what puts an "unsubscribe" button in Gmail's own
 * interface, and the One-Click form is what the big providers have required
 * of bulk senders since 2024. A shop without them is treated as a worse
 * sender than one with them, whatever the content says.
 */
export async function sendOne(args: {
  to: string;
  subject: string;
  html: string;
  text: string;
  unsubscribeUrl: string;
  fromName?: string;
  fromEmail?: string;
  replyTo?: string;
}) {
  const base = siteBase();
  return sendMail({
    to: args.to,
    subject: args.subject,
    html: args.html,
    text: args.text,
    replyTo: args.replyTo || undefined,
    headers: {
      'List-Unsubscribe': `<${args.unsubscribeUrl}>, <mailto:${
        (await getSettings()).email || 'info@design-sportswear.com'
      }?subject=unsubscribe>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      'Auto-Submitted': 'auto-generated',
      Precedence: 'bulk',
      'X-Campaign-Source': base,
    },
  });
}
