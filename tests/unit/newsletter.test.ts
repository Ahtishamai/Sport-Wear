import { describe, expect, it } from 'vitest';
import {
  audienceWhere,
  campaignProblem,
  contentWarnings,
  makeToken,
  mergeContacts,
  usableEmail,
  type Contact,
} from '@/lib/newsletter';
import {
  esc,
  renderEmail,
  renderText,
  safeHref,
  sanitizeRichText,
  type BrandBits,
  type EmailBlock,
} from '@/lib/newsletter-render';

const BRAND: BrandBits = {
  siteName: 'Design Sportswear',
  siteUrl: 'https://design-sportswear.com',
  address: '1601 Main St, Springfield, Massachusetts 01103',
  phone: '+1 (959) 241-9213',
  unsubscribeUrl: 'https://design-sportswear.com/unsubscribe/abc123',
};

describe('an address worth keeping', () => {
  it('takes an ordinary one, lower cased', () => {
    expect(usableEmail('  Amber@Example.COM ')).toBe('amber@example.com');
  });

  it('refuses what is not an address', () => {
    for (const bad of ['', '   ', 'amber', 'amber@', '@example.com', 'a b@example.com', null, undefined]) {
      expect(usableEmail(bad)).toBeNull();
    }
  });

  it('refuses the mailboxes that only send', () => {
    // Writing marketing to no-reply@ is how a shop talks to itself.
    expect(usableEmail('no-reply@example.com')).toBeNull();
    expect(usableEmail('noreply@example.com')).toBeNull();
    expect(usableEmail('postmaster@example.com')).toBeNull();
    expect(usableEmail('mailer-daemon@example.com')).toBeNull();
  });

  it('refuses one too long for the column', () => {
    expect(usableEmail('a'.repeat(200) + '@example.com')).toBeNull();
  });
});

describe('one row per person', () => {
  const at = (s: string) => new Date(s);

  it('merges the same address however it was typed', () => {
    const rows: Contact[] = [
      { email: 'amber@example.com', name: 'Amber', source: 'quote', since: at('2026-03-01') },
      { email: 'AMBER@example.com ', name: '', source: 'order', since: at('2026-06-01') },
    ];
    expect(mergeContacts(rows)).toHaveLength(1);
  });

  it('keeps the earliest dealing as the start of the relationship', () => {
    const rows: Contact[] = [
      { email: 'a@example.com', name: '', source: 'order', since: at('2026-06-01') },
      { email: 'a@example.com', name: '', source: 'quote', since: at('2026-03-01') },
    ];
    expect(mergeContacts(rows)[0].since).toEqual(at('2026-03-01'));
  });

  it('prefers the source that best explains the email', () => {
    // "You ordered from us" answers the question better than "you wrote once".
    const rows: Contact[] = [
      { email: 'a@example.com', name: '', source: 'contact', since: at('2026-01-01') },
      { email: 'a@example.com', name: '', source: 'order', since: at('2026-02-01') },
    ];
    expect(mergeContacts(rows)[0].source).toBe('order');
  });

  it('keeps a name over no name', () => {
    const rows: Contact[] = [
      { email: 'a@example.com', name: '', source: 'quote', since: null },
      { email: 'a@example.com', name: 'Amber', source: 'quote', since: null },
    ];
    expect(mergeContacts(rows)[0].name).toBe('Amber');
  });

  it('drops the rows that were never addresses', () => {
    const rows: Contact[] = [
      { email: 'fine@example.com', name: '', source: 'quote', since: null },
      { email: 'not-an-address', name: '', source: 'quote', since: null },
      { email: '', name: '', source: 'quote', since: null },
    ];
    expect(mergeContacts(rows).map((r) => r.email)).toEqual(['fine@example.com']);
  });
});

describe('the unsubscribe token', () => {
  it('is long and unguessable enough to be one person’s', () => {
    const seen = new Set(Array.from({ length: 500 }, () => makeToken()));
    expect(seen.size).toBe(500);
    expect(makeToken()).toMatch(/^[a-z0-9]{24}$/);
  });

  it('has no letters that are read wrong out loud or in print', () => {
    const all = Array.from({ length: 200 }, () => makeToken()).join('');
    expect(all).not.toMatch(/[l]/);
  });
});

describe('who a campaign goes to', () => {
  it('is only people who have not said no', () => {
    expect(audienceWhere(null)).toEqual({ status: 'SUBSCRIBED' });
  });

  it('narrows to the chosen sources', () => {
    expect(audienceWhere({ sources: ['order', 'quote'] })).toEqual({
      status: 'SUBSCRIBED',
      source: { in: ['order', 'quote'] },
    });
  });

  it('treats an empty choice as everybody, not nobody', () => {
    expect(audienceWhere({ sources: [] })).toEqual({ status: 'SUBSCRIBED' });
  });
});

describe('whether a campaign may be sent', () => {
  const ready = { subject: 'Spring kit', html: '<p>hello</p>', fromEmail: 'a@b.com', recipients: 12 };

  it('is allowed when it is ready', () => {
    expect(campaignProblem(ready)).toBeNull();
  });

  it('refuses one with nothing in it', () => {
    expect(campaignProblem({ ...ready, html: '' })).toContain('nothing in it');
    expect(campaignProblem({ ...ready, subject: '  ' })).toContain('subject');
    expect(campaignProblem({ ...ready, fromEmail: '' })).toContain('comes from');
  });

  it('refuses to send the same thing twice', () => {
    expect(campaignProblem({ ...ready, status: 'SENT' })).toContain('already been sent');
    expect(campaignProblem({ ...ready, status: 'SENDING' })).toContain('already going out');
  });

  it('refuses a send to nobody', () => {
    expect(campaignProblem({ ...ready, recipients: 0 })).toContain('Nobody');
  });
});

describe('what gets a message filtered', () => {
  const ok = { subject: 'Spring kit is ready', html: '<p>' + 'word '.repeat(60) + '</p>', hasUnsubscribe: true, hasAddress: true };

  it('says nothing about a reasonable message', () => {
    expect(contentWarnings(ok)).toEqual([]);
  });

  it('insists on a way out and an address', () => {
    const w = contentWarnings({ ...ok, hasUnsubscribe: false, hasAddress: false }).map((x) => x.what);
    expect(w).toContain('No way to unsubscribe');
    expect(w).toContain('No postal address');
  });

  it('catches shouting and selling in the subject', () => {
    expect(contentWarnings({ ...ok, subject: 'FREE KIT NOW' }).map((x) => x.what)).toContain(
      'Subject is all capitals'
    );
    expect(contentWarnings({ ...ok, subject: 'Act now!! save!!' }).map((x) => x.what)).toContain(
      'Exclamation marks in the subject'
    );
    expect(contentWarnings({ ...ok, subject: 'Click here to buy now' }).map((x) => x.what)).toContain(
      'Salesy words in the subject'
    );
  });

  it('catches a message that is all picture', () => {
    const w = contentWarnings({
      ...ok,
      html: '<img src="a.jpg" alt="kit"><img src="b.jpg" alt="kit">',
    }).map((x) => x.what);
    expect(w).toContain('Mostly pictures');
  });

  it('catches an image nobody can read when images are off', () => {
    const w = contentWarnings({ ...ok, html: ok.html + '<img src="a.jpg">' }).map((x) => x.what);
    expect(w).toContain('An image with no alt text');
  });
});

describe('the HTML that actually gets sent', () => {
  const blocks: EmailBlock[] = [
    { kind: 'heading', text: 'Spring kit is ready' },
    { kind: 'text', html: '<p>New designs for the season.</p>' },
    { kind: 'button', label: 'See them', href: 'https://design-sportswear.com/collections' },
  ];

  it('carries the way out, the address and the reason', () => {
    const html = renderEmail(blocks, BRAND, 'Twelve new designs');
    expect(html).toContain(BRAND.unsubscribeUrl);
    expect(html).toContain('1601 Main St');
    expect(html).toContain('You are getting this because');
  });

  it('shows the preheader to the mail client and not to the reader', () => {
    const html = renderEmail(blocks, BRAND, 'Twelve new designs');
    expect(html).toContain('Twelve new designs');
    expect(html).toMatch(/display:none;max-height:0/);
  });

  it('is built from tables, because half of email still is', () => {
    const html = renderEmail(blocks, BRAND);
    expect(html).toContain('role="presentation"');
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('max-width:620px');
  });

  it('escapes what the shop typed', () => {
    const html = renderEmail([{ kind: 'heading', text: '<script>alert(1)</script>' }], BRAND);
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('has a plain text twin that still says how to get out', () => {
    const text = renderText(blocks, BRAND);
    expect(text).toContain('SPRING KIT IS READY');
    expect(text).toContain('Unsubscribe: ' + BRAND.unsubscribeUrl);
    expect(text).not.toContain('<');
  });
});

describe('what may be typed into a text block', () => {
  it('keeps the formatting an email can rely on', () => {
    const out = sanitizeRichText('<p>Hello <strong>there</strong> and <em>welcome</em></p>');
    expect(out).toContain('<strong>there</strong>');
    expect(out).toContain('<em>welcome</em>');
  });

  it('removes a script however it is dressed up', () => {
    expect(sanitizeRichText('<script>alert(1)</script>')).not.toContain('alert');
    expect(sanitizeRichText('<SCRIPT >alert(1)</SCRIPT>')).not.toContain('alert');
    expect(sanitizeRichText('<p onclick="alert(1)">hi</p>')).not.toContain('onclick');
    expect(sanitizeRichText('<iframe src="x"></iframe>')).not.toContain('iframe');
  });

  it('will not let a link run code', () => {
    const out = sanitizeRichText('<a href="javascript:alert(1)">tap</a>');
    expect(out).not.toContain('javascript:');
    expect(out).toContain('href="#"');
  });

  it('drops a tag nobody thought about rather than trusting it', () => {
    expect(sanitizeRichText('<marquee>hi</marquee>')).toBe('hi');
    expect(sanitizeRichText('<custom-thing>hi</custom-thing>')).toBe('hi');
  });
});

describe('a link in an email', () => {
  it('keeps the ones a mail client can follow', () => {
    expect(safeHref('https://example.com/x')).toBe('https://example.com/x');
    expect(safeHref('mailto:a@b.com')).toBe('mailto:a@b.com');
    expect(safeHref('/collections')).toBe('/collections');
  });

  it('refuses the ones that are an attack or a mistake', () => {
    expect(safeHref('javascript:alert(1)')).toBe('#');
    expect(safeHref('data:text/html,<script>')).toBe('#');
    expect(safeHref('')).toBe('#');
  });
});

describe('escaping', () => {
  it('handles the five characters that break out of HTML', () => {
    expect(esc(`<>&"'`)).toBe('&lt;&gt;&amp;&quot;&#39;');
  });
});
