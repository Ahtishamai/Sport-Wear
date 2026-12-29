import { prisma } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { siteBase } from '@/lib/seo';
import { faqGroupsIn } from '@/lib/schema';

/**
 * The site in Markdown, for something reading it rather than looking at it.
 *
 * A product page is about 200 KB of HTML, nearly all of which is layout: the
 * header, the nav, the quote form, the cart, the scripts. The same product
 * described in Markdown is a couple of kilobytes, and an assistant answering
 * "who makes custom softball jerseys" pays for every one of those tokens.
 * Serving the short version costs the shop nothing and makes it cheaper to
 * quote, which is the whole point of being readable by machines.
 *
 * Reached two ways, both set up in middleware: ask for any address with
 * `Accept: text/markdown`, or put `.md` on the end of it. Either way the
 * HTML page is untouched, which matters - the pages are prerendered, and
 * negotiating on the page itself would have taken them out of that cache.
 *
 * Two rules carried over from the structured data, for the same reasons:
 * nothing is stated here that the page itself does not show, and no price
 * appears where the site is not showing one.
 */
export const revalidate = 600;

type Params = { params: Promise<{ slug?: string[] }> };

const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Strings out of a JSON column, whether it holds plain text or objects. */
function names(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((v) => (typeof v === 'string' ? v : clean((v as { name?: unknown })?.name)))
    .map(clean)
    .filter(Boolean);
}

const markdown = (body: string) =>
  new Response(body, {
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400',
      // The HTML page is the one to index; this is the same thing said twice.
      'x-robots-tag': 'noindex',
    },
  });

const missing = () =>
  new Response('# Not found\n\nThere is no page at this address.\n', {
    status: 404,
    headers: { 'content-type': 'text/markdown; charset=utf-8' },
  });

/**
 * The readable text inside a page's blocks.
 *
 * Pages are stored as a tree of blocks rather than as prose, so there is no
 * body to hand over. This walks the tree in order and keeps the fields that
 * hold words a visitor actually reads, which is enough to turn an FAQ page
 * into questions and answers and an about page into paragraphs. Anything it
 * does not recognise is skipped rather than guessed at: a wrong answer in a
 * machine-readable file is worse than a short one.
 */
function blockText(blocks: unknown): string[] {
  const out: string[] = [];
  const HEADINGS = new Set(['heading', 'title', 'eyebrow', 'question', 'q']);
  const BODIES = new Set(['body', 'text', 'copy', 'subtitle', 'answer', 'a', 'description']);

  const walk = (node: unknown) => {
    if (Array.isArray(node)) {
      for (const n of node) walk(n);
      return;
    }
    if (!node || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (typeof value === 'string') {
        const said = clean(value);
        // Skip the short machine-ish values: urls, icon names, css classes.
        if (!said || said.length < 3 || /^(https?:|\/|#)/.test(said)) continue;
        if (HEADINGS.has(key)) out.push(`### ${said}`);
        else if (BODIES.has(key)) out.push(said);
      } else {
        walk(value);
      }
    }
  };

  walk(blocks);
  // The same sentence can sit in a block twice (a heading and its own alt).
  return [...new Set(out)];
}

export async function GET(_req: Request, { params }: Params) {
  const base = siteBase();
  const slug = (await params).slug ?? [];

  try {
    const settings = await getSettings();
    const pricesShown = settings.showPrices !== false;

    /* ---------------------------------------------------------- a product */
    if (slug.length === 2 && slug[0] === 'products') {
      const p = await prisma.product.findFirst({
        where: { handle: slug[1], status: 'PUBLISHED' },
        include: {
          images: { orderBy: { position: 'asc' }, select: { url: true, alt: true } },
          collections: { select: { collection: { select: { handle: true, title: true } } } },
        },
      });
      if (!p) return missing();

      const priced = pricesShown && p.showPrice !== false && Number(p.basePrice) > 0;
      const sizes = names(p.sizes);
      const colorways = names(p.colorways);
      const sports = names(p.sports).filter((s) => s.toLowerCase() !== 'other');
      // Only the rows that actually hold a question and an answer: a spec
      // half filled in would otherwise print a heading with nothing under it.
      const specs = (Array.isArray(p.specs) ? (p.specs as { q?: string; a?: string }[]) : [])
        .filter((s) => clean(s?.q) && clean(s?.a));
      const trust = names(p.trustPoints);

      const body = [
        `# ${clean(p.title)}`,
        '',
        p.subtitle ? `> ${clean(p.subtitle)}` : null,
        p.subtitle ? '' : null,
        `- URL: ${base}/products/${p.handle}`,
        `- Category: ${clean(p.categoryLabel)}`,
        sports.length ? `- Sport: ${sports.join(', ')}` : null,
        sizes.length ? `- Sizes: ${sizes.join(', ')}` : null,
        colorways.length ? `- Colorways: ${colorways.join(', ')}` : null,
        priced
          ? `- Price: from $${Number(p.basePrice)} each, falling as the order grows`
          : '- Price: quoted per order. Asking for a quote is free.',
        p.sellOnline && priced ? '- Can be ordered online.' : '- Ordered by quote.',
        '',
        '## Description',
        '',
        clean(p.description) || 'Built to order in the shop.',
        '',
        trust.length ? '## What is included' : null,
        trust.length ? '' : null,
        ...trust.map((t) => `- ${t}`),
        trust.length ? '' : null,
        specs.length ? '## Details' : null,
        specs.length ? '' : null,
        ...specs.flatMap((s) => [`**${clean(s.q)}**`, '', clean(s.a), '']),
        p.images.length ? '## Photographs' : null,
        p.images.length ? '' : null,
        ...p.images.map((i) => `- ![${clean(i.alt) || clean(p.title)}](${base}${i.url})`),
        p.images.length ? '' : null,
        p.collections.length ? '## Listed in' : null,
        p.collections.length ? '' : null,
        ...p.collections.map(
          (c) => `- [${clean(c.collection.title)}](${base}/collections/${c.collection.handle})`
        ),
        '',
      ];
      return markdown(body.filter((l) => l !== null).join('\n'));
    }

    /* ------------------------------------------------------- a collection */
    if (slug.length === 2 && slug[0] === 'collections') {
      const c = await prisma.collection.findFirst({
        where: { handle: slug[1], status: 'PUBLISHED' },
        include: {
          products: {
            orderBy: { position: 'asc' },
            select: {
              product: {
                select: {
                  handle: true,
                  title: true,
                  categoryLabel: true,
                  basePrice: true,
                  showPrice: true,
                  status: true,
                },
              },
            },
          },
        },
      });
      if (!c) return missing();

      const live = c.products.map((r) => r.product).filter((p) => p.status === 'PUBLISHED');

      const body = [
        `# ${clean(c.title)}`,
        '',
        clean(c.seoDescription) || clean(c.description)
          ? `> ${clean(c.seoDescription) || clean(c.description)}`
          : null,
        '',
        `- URL: ${base}/collections/${c.handle}`,
        `- Designs: ${live.length}`,
        '',
        live.length ? '## Designs' : null,
        live.length ? '' : null,
        ...live.map((p) => {
          const priced = pricesShown && p.showPrice !== false && Number(p.basePrice) > 0;
          const tail = priced ? ` - from $${Number(p.basePrice)} each` : ' - quoted per order';
          return `- [${clean(p.title)}](${base}/products/${p.handle})${tail}`;
        }),
        '',
        // Already Markdown in the database, so it goes in as it stands.
        clean(c.bodyCopy) ? c.bodyCopy : null,
        clean(c.bodyCopy) ? '' : null,
      ];
      return markdown(body.filter((l) => l !== null).join('\n'));
    }

    /* ------------------------------------------------------------- a page */
    if (slug.length === 1) {
      const p = await prisma.page.findFirst({
        where: { slug: slug[0], status: 'PUBLISHED' },
        select: { slug: true, title: true, seoDescription: true, blocks: true },
      });
      if (!p) return missing();

      const groups = faqGroupsIn(p.blocks);
      const questions = groups.length
        ? await prisma.faq.findMany({
            where: { group: { in: groups }, published: true },
            orderBy: { position: 'asc' },
            select: { question: true, answer: true },
          })
        : [];

      const body = [
        `# ${clean(p.title)}`,
        '',
        clean(p.seoDescription) ? `> ${clean(p.seoDescription)}` : null,
        clean(p.seoDescription) ? '' : null,
        `- URL: ${base}/${p.slug}`,
        '',
        ...blockText(p.blocks).flatMap((line) => [line, '']),
        questions.length ? '## Questions' : null,
        questions.length ? '' : null,
        ...questions.flatMap((q) => [
          `**${clean(q.question)}**`,
          '',
          clean(q.answer),
          '',
        ]),
      ];
      return markdown(body.filter((l) => l !== null).join('\n'));
    }

    /* ------------------------------------------------------------- the site */
    const collections = await prisma.collection.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: { position: 'asc' },
      select: { handle: true, title: true, _count: { select: { products: true } } },
    });

    const body = [
      `# ${settings.siteName}`,
      '',
      `> ${clean(settings.tagline) || 'Custom baseball and softball uniforms, made in our own shop.'}`,
      '',
      'Every address on this site is also available as Markdown: ask for it with',
      '`Accept: text/markdown`, or add `.md` to the end of the address.',
      '',
      '## Collections',
      '',
      ...collections
        .filter((c) => c._count.products > 0)
        .map(
          (c) =>
            `- [${clean(c.title)}](${base}/collections/${c.handle}.md) (${c._count.products} designs)`
        ),
      '',
      '## Also',
      '',
      `- [What this shop is](${base}/llms.txt)`,
      `- [Every address](${base}/sitemap.xml)`,
      settings.phone ? `- Phone: ${settings.phone}` : null,
      settings.email ? `- Email: ${settings.email}` : null,
      '',
    ];
    return markdown(body.filter((l) => l !== null).join('\n'));
  } catch {
    // A database that is down is no reason to answer with a 500 here: the
    // address of the site is still true and still worth handing over.
    return markdown(
      [`# ${base}`, '', `- [What this shop is](${base}/llms.txt)`, ''].join('\n')
    );
  }
}
