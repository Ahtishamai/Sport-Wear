import { prisma } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { siteBase } from '@/lib/seo';

/**
 * The shop as an MCP server, so an assistant can look things up here instead
 * of guessing from whatever it once read.
 *
 * Deliberately read only. This endpoint is public and unauthenticated, which
 * is what makes it useful - no key to hand out, nothing to configure - and
 * that same openness is why nothing here writes. A `submit_quote` tool would
 * be a form anyone on the internet could post to a live inbox, so an agent
 * that wants to start a quote is given the address of the quote form and the
 * customer fills it in. The shop's inbox stays the shop's.
 *
 * Transport is Streamable HTTP, stateless: one POST carrying one JSON-RPC
 * message, one JSON response. No sessions, nothing kept between calls, which
 * is what suits a shared host that may run several copies of the app.
 *
 * The answers follow the same two rules as the rest of the site: nothing is
 * stated that a page does not show, and no price is quoted where the site is
 * not showing one.
 */
export const dynamic = 'force-dynamic';

/** The spec revisions this server knows how to answer. Newest first. */
const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26'];
const SERVER_VERSION = '1.0.0';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, MCP-Protocol-Version, Accept',
};

type Json = Record<string, unknown>;

const ok = (id: unknown, result: Json) =>
  Response.json({ jsonrpc: '2.0', id, result }, { headers: CORS });

const fail = (id: unknown, code: number, message: string) =>
  Response.json({ jsonrpc: '2.0', id, error: { code, message } }, { headers: CORS });

/** A tool result, as MCP wants it: content blocks rather than a bare value. */
const text = (id: unknown, value: unknown) =>
  ok(id, {
    content: [
      {
        type: 'text',
        text: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
      },
    ],
  });

const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();

function names(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((v) => (typeof v === 'string' ? v : clean((v as { name?: unknown })?.name)))
    .map(clean)
    .filter(Boolean);
}

/**
 * What a product costs, said the way the site says it.
 *
 * The site hides prices unless both switches are on, and a figure handed to
 * an assistant is a figure it will repeat to a customer. So where the page
 * shows no price this says so in words rather than quietly returning a
 * number from the database that nobody is meant to see.
 */
function priceOf(
  p: { basePrice: unknown; showPrice: boolean; sellOnline: boolean },
  pricesShown: boolean
) {
  const shown = pricesShown && p.showPrice !== false && Number(p.basePrice) > 0;
  if (!shown) {
    return {
      quoted: true,
      note: 'Quoted per order. A quote is free and comes back within 24 hours.',
    };
  }
  return {
    quoted: false,
    fromPerPiece: Number(p.basePrice),
    currency: 'USD',
    note: 'Price per piece, falling as the order grows. Team pricing starts at 12 pieces.',
    orderableOnline: p.sellOnline === true,
  };
}

const TOOLS = [
  {
    name: 'search_products',
    title: 'Search uniforms and gear',
    description:
      'Search the catalogue by words in the name or description. Use it to answer "do you make X" ' +
      'and to find the page for a design. Returns handles that get_product takes.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words to look for, e.g. "pinstripe" or "hoodie".' },
        sport: { type: 'string', description: 'Narrow to a sport, e.g. "Softball" or "Baseball".' },
        limit: { type: 'number', description: 'How many to return. 1 to 50, default 10.' },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'get_product',
    title: 'Get one design',
    description:
      'Everything the product page shows for one design: description, sizes, colorways, ' +
      'what is included, photographs and how it is priced.',
    inputSchema: {
      type: 'object',
      properties: {
        handle: { type: 'string', description: 'The product handle, as search_products returns.' },
      },
      required: ['handle'],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'list_collections',
    title: 'List the collections',
    description:
      'Every published collection with how many designs is on it. The way to see what the shop ' +
      'makes before searching for something in particular.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'get_collection',
    title: 'Get one collection',
    description: 'The designs on one collection, in the order the page shows them.',
    inputSchema: {
      type: 'object',
      properties: {
        handle: {
          type: 'string',
          description: 'The collection handle, as list_collections returns.',
        },
      },
      required: ['handle'],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'get_shop_info',
    title: 'About the shop',
    description:
      'Who the shop is and how an order runs: contact details, turnaround, minimums, what is ' +
      'included in a price, and where to ask for a quote.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

async function runTool(name: string, args: Json, base: string) {
  const settings = await getSettings();
  const pricesShown = settings.showPrices !== false;

  if (name === 'search_products') {
    const query = clean(args.query);
    const sport = clean(args.sport);
    const limit = Math.min(50, Math.max(1, Number(args.limit) || 10));

    const rows = await prisma.product.findMany({
      where: {
        status: 'PUBLISHED',
        ...(query
          ? {
              OR: [
                { title: { contains: query } },
                { description: { contains: query } },
                { categoryLabel: { contains: query } },
              ],
            }
          : {}),
      },
      orderBy: [{ featured: 'desc' }, { position: 'asc' }],
      /*
       * Sport lives in a JSON column, so it is filtered below rather than in
       * SQL, and a wider slice is taken first to keep the filtered page full.
       *
       * Otherwise one more row than was asked for: enough to say truthfully
       * that there are more without fetching them.
       */
      take: sport ? 200 : limit + 1,
      select: {
        handle: true,
        title: true,
        subtitle: true,
        categoryLabel: true,
        basePrice: true,
        showPrice: true,
        sellOnline: true,
        sports: true,
      },
    });

    const matched = sport
      ? rows.filter((r) =>
          names(r.sports).some((s) => s.toLowerCase() === sport.toLowerCase())
        )
      : rows;

    const page = matched.slice(0, limit);
    return {
      matched: matched.length,
      returned: page.length,
      ...(page.length < matched.length
        ? { note: 'More matched than were returned. Raise `limit` to see the rest.' }
        : {}),
      products: page.map((r) => ({
        handle: r.handle,
        title: clean(r.title),
        category: clean(r.categoryLabel),
        summary: clean(r.subtitle) || undefined,
        sports: names(r.sports).filter((s) => s.toLowerCase() !== 'other'),
        price: priceOf(r, pricesShown),
        url: `${base}/products/${r.handle}`,
      })),
    };
  }

  if (name === 'get_product') {
    const handle = clean(args.handle);
    const p = await prisma.product.findFirst({
      where: { handle, status: 'PUBLISHED' },
      include: {
        images: { orderBy: { position: 'asc' }, select: { url: true, alt: true } },
        collections: { select: { collection: { select: { handle: true, title: true } } } },
      },
    });
    if (!p) return { error: `No published product with the handle "${handle}".` };

    const specs = (Array.isArray(p.specs) ? (p.specs as { q?: string; a?: string }[]) : [])
      .filter((s) => clean(s?.q) && clean(s?.a))
      .map((s) => ({ question: clean(s.q), answer: clean(s.a) }));

    return {
      handle: p.handle,
      title: clean(p.title),
      summary: clean(p.subtitle) || undefined,
      category: clean(p.categoryLabel),
      description: clean(p.description),
      sports: names(p.sports).filter((s) => s.toLowerCase() !== 'other'),
      sizes: names(p.sizes),
      colorways: names(p.colorways),
      included: names(p.trustPoints),
      details: specs.length ? specs : undefined,
      price: priceOf(p, pricesShown),
      images: p.images.map((i) => ({ url: `${base}${i.url}`, alt: clean(i.alt) || undefined })),
      collections: p.collections.map((c) => ({
        handle: c.collection.handle,
        title: clean(c.collection.title),
      })),
      url: `${base}/products/${p.handle}`,
      markdown: `${base}/products/${p.handle}.md`,
    };
  }

  if (name === 'list_collections') {
    const rows = await prisma.collection.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: { position: 'asc' },
      select: {
        handle: true,
        title: true,
        seoDescription: true,
        description: true,
        _count: { select: { products: true } },
      },
    });
    return {
      collections: rows
        .filter((c) => c._count.products > 0)
        .map((c) => ({
          handle: c.handle,
          title: clean(c.title),
          designs: c._count.products,
          summary: clean(c.seoDescription) || clean(c.description) || undefined,
          url: `${base}/collections/${c.handle}`,
        })),
    };
  }

  if (name === 'get_collection') {
    const handle = clean(args.handle);
    const c = await prisma.collection.findFirst({
      where: { handle, status: 'PUBLISHED' },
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
                sellOnline: true,
                status: true,
              },
            },
          },
        },
      },
    });
    if (!c) return { error: `No published collection with the handle "${handle}".` };

    const live = c.products.map((r) => r.product).filter((p) => p.status === 'PUBLISHED');
    return {
      handle: c.handle,
      title: clean(c.title),
      summary: clean(c.seoDescription) || clean(c.description) || undefined,
      designs: live.length,
      products: live.map((p) => ({
        handle: p.handle,
        title: clean(p.title),
        category: clean(p.categoryLabel),
        price: priceOf(p, pricesShown),
        url: `${base}/products/${p.handle}`,
      })),
      url: `${base}/collections/${c.handle}`,
      markdown: `${base}/collections/${c.handle}.md`,
    };
  }

  if (name === 'get_shop_info') {
    return {
      name: settings.siteName,
      summary: clean(settings.tagline) || undefined,
      contact: {
        phone: settings.phone || undefined,
        email: settings.email || undefined,
        address: settings.address || undefined,
      },
      howItWorks: [
        'Send team colors, a logo, or a photo of last season. Artwork is not needed to start.',
        'A free mockup comes back, usually within 24 hours.',
        'Revise it as often as you like. Nothing is charged until it is approved.',
        'Confirm the size run; the order ships 3 to 4 weeks after approval.',
      ],
      included: [
        'Player names, numbers and logos',
        'Unlimited colors and unlimited revisions',
        'No art or setup fees',
        'Free shipping on every order',
      ],
      facts: {
        printing: 'Full sublimation, so the dye is part of the fabric and cannot crack or peel.',
        sizes: 'YS to 3XL, and one order may mix every size at the same price each.',
        teamPricing: 'Team pricing starts at 12 pieces. This is a price break, not a minimum.',
        turnaround: '3 to 4 weeks from artwork approval. A 2 week rush is available for a fee.',
      },
      quotes: {
        note: 'This server is read only and cannot submit a quote. Send the customer here.',
        url: `${base}/contact`,
      },
      links: {
        site: base,
        summaryForModels: `${base}/llms.txt`,
        everyAddress: `${base}/sitemap.xml`,
      },
    };
  }

  return { error: `There is no tool called "${name}".` };
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

/** Some clients probe GET for a server-sent stream. This one has none. */
export async function GET() {
  return Response.json(
    {
      name: 'Design Sportswear',
      transport: 'streamable-http',
      note: 'POST a JSON-RPC 2.0 message here. GET carries no stream: this server is stateless.',
      serverCard: `${siteBase()}/.well-known/mcp/server-card.json`,
    },
    { status: 200, headers: CORS }
  );
}

export async function POST(req: Request) {
  const base = siteBase();

  let msg: Json;
  try {
    msg = (await req.json()) as Json;
  } catch {
    return fail(null, -32700, 'Parse error: the body is not JSON.');
  }

  const id = 'id' in msg ? msg.id : null;
  const method = String(msg.method ?? '');

  try {
    // A notification carries no id and expects no reply.
    if (method.startsWith('notifications/')) return new Response(null, { status: 202, headers: CORS });

    if (method === 'initialize') {
      const asked = String((msg.params as Json)?.protocolVersion ?? '');
      return ok(id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: {
          name: 'design-sportswear',
          title: 'Design Sportswear',
          version: SERVER_VERSION,
        },
        instructions:
          'The catalogue of a custom baseball and softball uniform shop. Read only: look designs ' +
          'up, then send the customer to the page to ask for a quote. Where a design is returned ' +
          'as quoted rather than priced, do not invent a figure for it.',
      });
    }

    if (method === 'ping') return ok(id, {});

    if (method === 'tools/list') return ok(id, { tools: TOOLS });

    if (method === 'tools/call') {
      const params = (msg.params ?? {}) as Json;
      const name = String(params.name ?? '');
      if (!TOOLS.some((t) => t.name === name)) {
        return fail(id, -32602, `There is no tool called "${name}".`);
      }
      const result = await runTool(name, (params.arguments ?? {}) as Json, base);
      return text(id, result);
    }

    return fail(id, -32601, `Method "${method}" is not one this server answers.`);
  } catch {
    // The shape of the failure is never handed back: it would describe the
    // database to anybody who asked.
    return fail(id, -32603, 'The server could not complete that request.');
  }
}
