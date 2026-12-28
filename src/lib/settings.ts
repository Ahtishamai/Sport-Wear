import 'server-only';
import { cache } from 'react';
import { prisma, plain } from './db';
import { bustResource, shared } from './cache';

export type SiteSettings = {
  siteName: string;
  tagline: string;
  logoDark: string;
  logoLight: string;
  favicon: string;
  phone: string;
  phoneHref: string;
  email: string;
  address: string;
  announcement: string[];
  announcementEnabled: boolean;
  footerBlurb: string;
  social: { label: string; short: string; href: string }[];
  copyright: string;
  footerMeta: string;
  quoteHeadline: string;
  quoteEyebrow: string;
  quoteReassurance: string;
  quoteSuccessTitle: string;
  quoteSuccessBody: string;
  deadlineOptions: string[];
  sportOptions: string[];
  defaultSeoTitle: string;
  defaultSeoDescription: string;
  /**
   * Whether a product page may be indexed on its own.
   *
   * Off is a real strategy rather than a mistake, and for a catalogue of
   * near identical designs it is usually the right one: seventy pages that
   * differ only by a photograph compete with each other and with the shelf
   * they sit on, and the shelf is the page with the writing on it. Off, the
   * products stay on the site, stay linked and stay crawlable — a search
   * engine is simply asked to rank the collection instead.
   */
  indexProducts: boolean;
  /**
   * Who gets told when a form is filled in.
   *
   * A shop is rarely one person: the owner wants the lead, the art team
   * wants the artwork, and somebody covers the week the owner is away.
   * Empty falls back to the contact address, so nothing is lost by leaving
   * it alone.
   */
  notifyEmails: string[];
  gtmId: string;
  ga4Id: string;
  /** The token Search Console asks to find in the page head. */
  googleSiteVerification: string;
  // ---- order tracking (Google Sheet) ----
  trackingEnabled: boolean;
  trackingSheetUrl: string;
  trackingSheetTab: string;
  trackingCacheMinutes: number;
  trackingHeading: string;
  trackingIntro: string;
  trackingPlaceholder: string;
  trackingNotFound: string;
  trackingHelp: string;
  // ---- team stores & payments ----
  paypalEnabled: boolean;
  paypalMode: 'sandbox' | 'live';
  paypalClientId: string;
  storeCurrency: string;
  storeOrderNote: string;
  /** Turn every price off across the catalogue, home page and product pages. */
  showPrices: boolean;
  // ---- seasonal ----
  /**
   * The New Year dressing: a countdown ribbon above the announcement bar and
   * a drift of gold light over the dark sections. Off by default, because a
   * seasonal skin that outstays the season reads as neglect rather than
   * decoration.
   */
  newYearTheme: boolean;
  /**
   * The day it takes itself down, as YYYY-MM-DD. Checked on the server, so a
   * site left switched on simply stops wearing it rather than carrying a
   * countdown to a date that has passed.
   */
  newYearThemeEnds: string;
  /** The moment being counted to, as YYYY-MM-DD. Midnight, visitor's clock. */
  newYearThemeTarget: string;
  /** Shown in place of the countdown once the target has gone by. */
  newYearThemeMessage: string;
  // ---- order email ----
  /** The SMTP server itself lives in its own Setting row; see lib/mail.ts. */
  orderEmailsEnabled: boolean;
  /** Addresses that get a blind copy of every order, comma separated. */
  orderEmailCopyTo: string;
  orderEmailIntro: string;
  orderEmailFooter: string;
  // ---- pay an invoice ----
  /** The /pay page, where a customer settles an invoice already sent. */
  payEnabled: boolean;
  payHeading: string;
  payIntro: string;
  payHelp: string;
  /** Bounds on a customer-typed amount. Never trust the form for these. */
  payMin: number;
  payMax: number;
  paySuccessTitle: string;
  paySuccessBody: string;
};

export const DEFAULT_SETTINGS: SiteSettings = {
  siteName: 'Design Sportswear',
  tagline: 'Custom baseball & softball uniforms',
  logoDark: '/brand/logo-black.png',
  logoLight: '/brand/logo-white.png',
  favicon: '/favicon.ico',
  phone: '+1 (959) 241-9213',
  phoneHref: 'tel:+19592419213',
  email: 'info@design-sportswear.com',
  address: '1601 Main St, Springfield, Massachusetts 01103',
  announcement: [
    'FREE DIGITAL MOCKUP IN 24 HOURS',
    '3–4 WEEK TURNAROUND · 2-WEEK RUSH',
    'NO ART OR SETUP FEES',
  ],
  announcementEnabled: true,
  footerBlurb:
    'Custom sublimated baseball and softball uniforms, built in-house and delivered to your whole roster.',
  social: [
    { label: 'Facebook', short: 'f', href: 'https://facebook.com' },
    { label: 'Instagram', short: 'ig', href: 'https://instagram.com' },
    { label: 'TikTok', short: 'tt', href: 'https://tiktok.com' },
  ],
  copyright: '© 2026 Design Sportswear. All rights reserved.',
  footerMeta: 'Springfield, MA · Shipping nationwide',
  quoteHeadline: 'Request a quote',
  quoteEyebrow: 'NO OBLIGATION · 24H REPLY',
  quoteReassurance: 'No deposit, no obligation. We reply within 24 hours on business days.',
  quoteSuccessTitle: 'Request received',
  quoteSuccessBody:
    'Our art team will send your free mockup and a firm per-unit price within 24 hours.',
  deadlineOptions: ['3–4 weeks', '2-week rush', 'Just planning'],
  sportOptions: ['Baseball', 'Softball', 'Other'],
  defaultSeoTitle: 'Design Sportswear — Custom Baseball & Softball Uniforms',
  defaultSeoDescription:
    'Custom sublimated baseball and softball uniforms with a free digital mockup in 24 hours, 3–4 week turnaround and no art or setup fees.',
  indexProducts: true,
  notifyEmails: [],
  gtmId: '',
  ga4Id: '',
  googleSiteVerification: '',
  trackingEnabled: false,
  trackingSheetUrl: '',
  trackingSheetTab: '',
  trackingCacheMinutes: 5,
  trackingHeading: 'Track your order',
  trackingIntro: 'Enter your order number to check the status of your order.',
  trackingPlaceholder: 'e.g. DS20439',
  trackingNotFound:
    'We could not find that order number. Check it against your confirmation email, or call us and we will look it up.',
  trackingHelp: 'Your order number is on your confirmation email, in the form DS20439.',
  paypalEnabled: false,
  paypalMode: 'sandbox',
  paypalClientId: '',
  storeCurrency: 'USD',
  storeOrderNote: 'Orders are produced once the store closes and ship to your team contact.',
  showPrices: true,
  newYearTheme: false,
  newYearThemeEnds: '2027-01-07',
  newYearThemeTarget: '2027-01-01',
  newYearThemeMessage: 'HAPPY NEW YEAR — THE 2027 SEASON STARTS NOW',
  orderEmailsEnabled: true,
  orderEmailCopyTo: '',
  orderEmailIntro:
    'Thanks for ordering with us. Everything below is confirmed and in the queue — we produce the whole team together once the store closes, then ship to your team contact.',
  orderEmailFooter:
    'Keep this email: your order number is how we find you. If anything looks wrong, just reply and we will sort it out.',
  payEnabled: true,
  payHeading: 'Pay for your order',
  payIntro:
    'Already have an invoice from us? Enter your invoice number and the amount shown on it, then pay securely with PayPal or any card.',
  payHelp:
    'Your invoice number is at the top of the invoice we emailed you. Pay the exact amount shown on it — if it looks wrong, call us before paying.',
  payMin: 1,
  payMax: 10000,
  paySuccessTitle: 'Payment received',
  paySuccessBody:
    'Thank you. Your payment is confirmed and a receipt is on its way to your email. Keep the reference below in case you need to ask us about it.',
};

const SETTINGS_KEY = 'site';

/**
 * The site's own name, numbers and words, read once for every page.
 *
 * It is the same for every visitor and changes when somebody saves the
 * settings screen, so it is held between requests and cleared by that save
 * rather than fetched again by each page. A database that cannot be reached
 * falls back to the last good answer, and to the defaults below if there has
 * never been one — see lib/fallback.ts for why that is said out loud.
 */
export const getSettings = cache(
  shared(
    'settings',
    ['settings'],
    async (): Promise<SiteSettings> => {
      const row = await prisma.setting.findUnique({ where: { key: SETTINGS_KEY } });
      if (!row) return DEFAULT_SETTINGS;
      return { ...DEFAULT_SETTINGS, ...(plain(row.value) as Partial<SiteSettings>) };
    },
    DEFAULT_SETTINGS
  )
);

export async function saveSettings(patch: Partial<SiteSettings>) {
  const current = await getSettings();
  const value = { ...current, ...patch };
  await prisma.setting.upsert({
    where: { key: SETTINGS_KEY },
    create: { key: SETTINGS_KEY, value },
    update: { value },
  });
  // Every page is drawn from these, so the held answer goes with the save.
  bustResource('settings');
  return value;
}
