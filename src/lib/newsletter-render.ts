/**
 * Turning what the editor holds into HTML a mail client will actually show.
 *
 * Email is not the web. Outlook renders with Word, Gmail strips anything it
 * has not heard of, and a stylesheet in the head is thrown away by about half
 * of them. So this emits tables with inline styles, which is ugly and is also
 * the only thing that works everywhere.
 *
 * Pure: blocks in, string out. No database, no request, nothing async, so the
 * markup somebody previews is provably the markup that gets sent.
 */

export type EmailBlock =
  | { kind: 'heading'; text: string; level?: 1 | 2 }
  | { kind: 'text'; html: string }
  | { kind: 'image'; src: string; alt?: string; href?: string }
  | { kind: 'button'; label: string; href: string }
  | { kind: 'divider' }
  | { kind: 'spacer'; size?: number }
  | { kind: 'columns'; left: string; right: string }
  | { kind: 'html'; html: string };

export type BrandBits = {
  siteName: string;
  logoUrl?: string | null;
  address?: string | null;
  phone?: string | null;
  siteUrl: string;
  /** Where "stop sending me these" goes. Filled in per person. */
  unsubscribeUrl: string;
  preferencesUrl?: string;
};

const BRAND = '#FFD100';
const INK = '#101114';
const BODY = '#55575e';
const HAIRLINE = '#e6e6e2';
const WIDTH = 600;

/** Text that will sit inside HTML, with the five characters that break it out. */
export function esc(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * A link a mail client will follow and nothing else.
 *
 * `javascript:` and `data:` in an email are either an attack or a mistake,
 * and neither belongs in something sent to five hundred people, so anything
 * that is not plainly http or a mail link becomes the site's front page.
 */
export function safeHref(raw: unknown, fallback = '#'): string {
  const href = String(raw ?? '').trim();
  if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href) || href.startsWith('/')) return href;
  return fallback;
}

/**
 * The small amount of formatting allowed inside a text block.
 *
 * An allow list rather than a strip list: anything not named here is removed,
 * so a tag that nobody thought about cannot arrive by being unusual.
 */
export function sanitizeRichText(html: string): string {
  let out = String(html ?? '');
  out = out.replace(/<\s*(script|style|iframe|object|embed|form|input|meta|link)\b[\s\S]*?<\/\s*\1\s*>/gi, '');
  out = out.replace(/<\s*(script|style|iframe|object|embed|form|input|meta|link)\b[^>]*\/?>/gi, '');
  out = out.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  out = out.replace(/\s(href|src)\s*=\s*("|')?\s*(javascript|data|vbscript):[^"'>\s]*("|')?/gi, ' $1="#"');

  // Keep only the tags an email can rely on.
  const allowed = /^(p|br|strong|b|em|i|u|a|ul|ol|li|span|h3|h4|blockquote)$/i;
  out = out.replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (tag, name: string, attrs: string) => {
    if (!allowed.test(name)) return '';
    if (name.toLowerCase() === 'a') {
      const href = /href\s*=\s*("([^"]*)"|'([^']*)')/i.exec(attrs);
      const value = href ? (href[2] ?? href[3] ?? '') : '';
      return tag.startsWith('</')
        ? '</a>'
        : `<a href="${esc(safeHref(value))}" style="color:${INK};text-decoration:underline;">`;
    }
    return tag.startsWith('</') ? `</${name.toLowerCase()}>` : `<${name.toLowerCase()}>`;
  });

  return out;
}

const row = (inner: string, padding = '0 32px') =>
  `<tr><td style="padding:${padding};font-family:Arial,Helvetica,sans-serif;">${inner}</td></tr>`;

function blockHtml(b: EmailBlock): string {
  switch (b.kind) {
    case 'heading': {
      const size = b.level === 2 ? 20 : 26;
      return row(
        `<h${b.level === 2 ? 2 : 1} style="margin:0 0 8px;font-size:${size}px;line-height:1.25;color:${INK};font-weight:bold;">${esc(
          b.text
        )}</h${b.level === 2 ? 2 : 1}>`,
        '20px 32px 4px'
      );
    }
    case 'text':
      return row(
        `<div style="margin:0;font-size:16px;line-height:1.6;color:${BODY};">${sanitizeRichText(b.html)}</div>`,
        '8px 32px'
      );
    case 'image': {
      const img = `<img src="${esc(safeHref(b.src))}" alt="${esc(b.alt ?? '')}" width="${WIDTH - 64}" style="display:block;width:100%;max-width:${WIDTH - 64}px;height:auto;border:0;" />`;
      return row(b.href ? `<a href="${esc(safeHref(b.href))}">${img}</a>` : img, '12px 32px');
    }
    case 'button':
      return row(
        `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td bgcolor="${BRAND}" style="border-radius:2px;">
            <a href="${esc(safeHref(b.href))}" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:${INK};text-decoration:none;">${esc(
              b.label
            )}</a>
          </td></tr></table>`,
        '14px 32px'
      );
    case 'divider':
      return row(`<div style="border-top:1px solid ${HAIRLINE};font-size:0;line-height:0;">&nbsp;</div>`, '18px 32px');
    case 'spacer':
      return `<tr><td style="height:${Math.max(4, Math.min(80, Number(b.size) || 24))}px;font-size:0;line-height:0;">&nbsp;</td></tr>`;
    case 'columns':
      // Two cells that stack on a phone, by the only trick that works
      // everywhere: cells that are told to behave as blocks under a width.
      return row(
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td class="col" width="50%" valign="top" style="padding-right:12px;font-size:16px;line-height:1.6;color:${BODY};">${sanitizeRichText(
            b.left
          )}</td>
          <td class="col" width="50%" valign="top" style="padding-left:12px;font-size:16px;line-height:1.6;color:${BODY};">${sanitizeRichText(
            b.right
          )}</td>
        </tr></table>`,
        '8px 32px'
      );
    case 'html':
      // Typed by the shop, for the shop. Scripts still come out: an email
      // client would strip them anyway, and leaving them in makes the
      // preview a lie.
      return row(sanitizeRichText(b.html), '8px 32px');
    default:
      return '';
  }
}

/**
 * The whole message.
 *
 * The preheader is the line a mail client shows beside the subject. It is
 * hidden in the body and padded, because without the padding the client
 * helps itself to whatever text comes next instead.
 */
export function renderEmail(blocks: EmailBlock[], brand: BrandBits, preheader = ''): string {
  const body = (blocks ?? []).map(blockHtml).join('\n');
  const year = new Date().getFullYear();

  return `<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="light">
<title>${esc(brand.siteName)}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<style>
  body { margin:0; padding:0; width:100% !important; background:#f4f4f2; }
  img { -ms-interpolation-mode:bicubic; }
  a { color:${INK}; }
  @media only screen and (max-width:620px) {
    .wrap { width:100% !important; }
    .pad { padding-left:20px !important; padding-right:20px !important; }
    .col { display:block !important; width:100% !important; padding:0 0 16px 0 !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:#f4f4f2;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#f4f4f2;">${esc(
    preheader
  )}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f4f2;">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" class="wrap" width="${WIDTH}" cellpadding="0" cellspacing="0" border="0" style="width:${WIDTH}px;max-width:${WIDTH}px;background:#ffffff;border:1px solid ${HAIRLINE};">
      <tr><td align="center" style="padding:28px 32px 8px;">
        ${
          brand.logoUrl
            ? `<a href="${esc(brand.siteUrl)}"><img src="${esc(brand.logoUrl)}" alt="${esc(
                brand.siteName
              )}" height="36" style="display:block;border:0;height:36px;width:auto;" /></a>`
            : `<a href="${esc(brand.siteUrl)}" style="font-family:Arial,Helvetica,sans-serif;font-size:19px;font-weight:bold;color:${INK};text-decoration:none;">${esc(
                brand.siteName
              )}</a>`
        }
      </td></tr>
      ${body}
      <tr><td style="padding:28px 32px 32px;border-top:1px solid ${HAIRLINE};font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#6b6d74;">
        <p style="margin:0 0 8px;">${esc(brand.siteName)}${brand.address ? ' · ' + esc(brand.address) : ''}${
          brand.phone ? ' · ' + esc(brand.phone) : ''
        }</p>
        <p style="margin:0 0 10px;">You are getting this because you have ordered from us or asked us for a quote.</p>
        <p style="margin:0;">
          <a href="${esc(brand.unsubscribeUrl)}" style="color:#6b6d74;text-decoration:underline;">Unsubscribe</a>${
            brand.preferencesUrl
              ? ` &nbsp;·&nbsp; <a href="${esc(
                  brand.preferencesUrl
                )}" style="color:#6b6d74;text-decoration:underline;">Choose what you hear about</a>`
              : ''
          }
        </p>
        <p style="margin:10px 0 0;color:#8a8c93;">&copy; ${year} ${esc(brand.siteName)}</p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

/** The plain text version, for clients that will not show HTML. */
export function renderText(blocks: EmailBlock[], brand: BrandBits): string {
  const lines: string[] = [];
  for (const b of blocks ?? []) {
    switch (b.kind) {
      case 'heading':
        lines.push('', b.text.toUpperCase(), '');
        break;
      case 'text':
      case 'html':
        lines.push(stripToText(b.kind === 'text' ? b.html : b.html));
        break;
      case 'columns':
        lines.push(stripToText(b.left), stripToText(b.right));
        break;
      case 'button':
        lines.push(`${b.label}: ${safeHref(b.href)}`);
        break;
      case 'image':
        if (b.alt) lines.push(`[${b.alt}]`);
        break;
      case 'divider':
        lines.push('—'.repeat(24));
        break;
      default:
        break;
    }
  }
  lines.push(
    '',
    '—'.repeat(24),
    brand.siteName + (brand.address ? ' · ' + brand.address : ''),
    'You are getting this because you have ordered from us or asked us for a quote.',
    'Unsubscribe: ' + brand.unsubscribeUrl
  );
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function stripToText(html: string): string {
  return String(html ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .trim();
}
