import 'server-only';
import { cache } from 'react';
import { prisma } from './db';
import { shared } from './cache';
import type { CardPackage, CardProduct } from '@/components/blocks/primitives';
import type { CollectionCard, ReviewItem } from '@/components/blocks/sections';
import type { FaqItem } from '@/components/blocks/FaqBlock';
import type { NavLink } from '@/components/site/Header';
import { DEFAULT_TIERS, SIZE_RUN, tierLabel, tierPrice, type VolumeTier } from './utils';

const PUBLISHED = { status: 'PUBLISHED' as const };

// ------------------------------------------------------------------ products

const productSelect = {
  id: true,
  handle: true,
  title: true,
  basePrice: true,
  badge: true,
  categoryLabel: true,
  showPrice: true,
  images: { select: { url: true, alt: true }, orderBy: { position: 'asc' as const }, take: 1 },
};

type RawProduct = {
  id: string;
  handle: string;
  title: string;
  basePrice: unknown;
  badge: string | null;
  categoryLabel: string;
  showPrice: boolean;
  images: { url: string; alt: string }[];
};

function toCard(p: RawProduct): CardProduct {
  return {
    id: p.id,
    handle: p.handle,
    title: p.title,
    basePrice: Number(p.basePrice),
    badge: p.badge,
    categoryLabel: p.categoryLabel,
    showPrice: p.showPrice,
    image: p.images[0]?.url ?? null,
  };
}

/** Fisher–Yates, on a copy. */
function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const getProductsForBlock = cache(
  async (opts: {
    source?: string;
    collectionHandle?: string;
    handles?: string[];
    limit?: number;
    excludeId?: string;
    /**
     * `random` returns a shuffled pool larger than `limit`, for a grid to pick
     * from on every visit — see RandomPick. Anything else keeps the set order.
     */
    order?: string;
  }): Promise<CardProduct[]> => {
    const take = Math.min(Math.max(Number(opts.limit) || 4, 1), 24);
    const random = opts.order === 'random';
    // Enough to make repeat visits feel different without sending the whole
    // catalogue down with every page.
    const pool = random ? Math.min(24, Math.max(take * 3, 12)) : take;
    const where: Record<string, unknown> = { ...PUBLISHED };
    if (opts.excludeId) where.id = { not: opts.excludeId };

    const finish = (rows: RawProduct[]) =>
      (random ? shuffled(rows).slice(0, pool) : rows.slice(0, take)).map(toCard);

    if (opts.source === 'manual' && opts.handles?.length) {
      const rows = await prisma.product.findMany({
        where: { ...where, handle: { in: opts.handles } },
        select: productSelect,
      });
      const order = new Map(opts.handles.map((h, i) => [h, i]));
      return finish(rows.sort((a, b) => (order.get(a.handle) ?? 99) - (order.get(b.handle) ?? 99)));
    }

    if (opts.source === 'collection' && opts.collectionHandle) {
      const rows = await prisma.product.findMany({
        where: {
          ...where,
          collections: { some: { collection: { handle: opts.collectionHandle } } },
        },
        select: productSelect,
        orderBy: { position: 'asc' },
        // A random grid samples from the whole collection, not just the top.
        take: random ? 60 : take,
      });
      return finish(rows);
    }

    const rows = await prisma.product.findMany({
      where: opts.source === 'featured' ? { ...where, featured: true } : where,
      select: productSelect,
      orderBy: opts.source === 'newest' ? { createdAt: 'desc' } : { position: 'asc' },
      take: random ? 60 : take,
    });
    return finish(rows);
  }
);

export const getProductByHandle = cache(async (handle: string) => {
  const p = await prisma.product.findUnique({
    where: { handle },
    include: {
      images: { orderBy: { position: 'asc' } },
      // The three fields the product actually uses, not the whole row. An
      // `include` asks for every column, so a column added to collections
      // takes every product page down until the migration catches up — which
      // is exactly what happened when seoIndex was added.
      collections: {
        select: { collection: { select: { handle: true, title: true, status: true } } },
      },
    },
  });
  if (!p || p.status === 'ARCHIVED') return null;
  return {
    id: p.id,
    handle: p.handle,
    title: p.title,
    subtitle: p.subtitle,
    description: p.description,
    basePrice: Number(p.basePrice),
    badge: p.badge,
    categoryLabel: p.categoryLabel,
    // Empty on every product today; emitted in the product markup when a
    // shop owner fills it in. See the dashboard's search-appearance card.
    sku: p.sku,
    // Carried so the page can date itself: the same two values its
    // structured data, its meta tags and the sitemap all print.
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    showPrice: p.showPrice,
    askTeamName: p.askTeamName,
    askNumber: p.askNumber,
    sellOnline: p.sellOnline,
    status: p.status,
    seoTitle: p.seoTitle,
    seoDescription: p.seoDescription,
    images: p.images.map((i) => ({ url: i.url, alt: i.alt })),
    sports: (p.sports as string[] | null) ?? ['Baseball', 'Softball', 'Other'],
    colorways:
      (p.colorways as { name: string; from: string; to: string }[] | null) ?? DEFAULT_COLORWAYS,
    sizes: (p.sizes as string[] | null) ?? SIZE_RUN,
    defaultQty: (p.defaultQty as Record<string, number> | null) ?? { S: 2, M: 4, L: 4, XL: 2 },
    volumeTiers: (p.volumeTiers as VolumeTier[] | null) ?? DEFAULT_TIERS,
    specs: (p.specs as { q: string; a: string }[] | null) ?? [],
    trustPoints:
      (p.trustPoints as string[] | null) ?? [
        'No deposit to get a quote',
        'Names & numbers included',
        'Reorders anytime',
      ],
    collections: p.collections.map((c) => ({
      handle: c.collection.handle,
      title: c.collection.title,
      published: c.collection.status === 'PUBLISHED',
    })),
  };
});

export type ProductDetail = NonNullable<Awaited<ReturnType<typeof getProductByHandle>>>;

export const DEFAULT_COLORWAYS = [
  { name: 'Navy / Gold', from: '#16264B', to: '#FFD100' },
  { name: 'Black / Red', from: '#1A1A1A', to: '#C42027' },
  { name: 'Royal / White', from: '#1B4FD8', to: '#F2F2EF' },
  { name: 'Forest / Cream', from: '#1E4632', to: '#E8DFC8' },
  { name: 'Maroon / Grey', from: '#6B1D2B', to: '#9DA1A8' },
];

// ------------------------------------------------------------------ collections

export const getCollectionCards = cache(async (limit = 12): Promise<CollectionCard[]> => {
  const rows = await prisma.collection.findMany({
    where: PUBLISHED,
    orderBy: { position: 'asc' },
    take: limit,
    select: {
      id: true,
      handle: true,
      title: true,
      subtitle: true,
      thumbUrl: true,
      bannerUrl: true,
      _count: { select: { products: true } },
    },
  });
  return rows.map((c) => ({
    id: c.id,
    handle: c.handle,
    title: c.title,
    subtitle: c.subtitle,
    thumbUrl: c.thumbUrl ?? c.bannerUrl,
    count: c._count.products,
  }));
});

/** A collection in a menu or a sidebar: a parent, or one filed under one. */
export type CollectionNode = {
  id: string;
  handle: string;
  title: string;
  count: number;
  /**
   * The collections this one sits under — empty when it is a primary one.
   * More than one is normal: a pinstripe pants collection is filed under
   * both the baseball and the softball side, and is listed under each.
   */
  parentIds: string[];
};

type NavNode = CollectionNode & { showInNav: boolean };

/**
 * Every published collection, with how many live products it holds.
 *
 * A parent's count includes whatever sits in its sub-collections, because its
 * page shows those products too — and counts each product once even when it
 * is filed in both the parent and a child, so the number beside the link is
 * the number of products the page actually lists.
 */
const publishedCollections = cache(
  shared(
    'collections',
    // The counts come from the products as much as the collections, so a
    // product being published or filed elsewhere has to clear this too.
    ['collections', 'products'],
    readPublishedCollections,
    []
  )
);

async function readPublishedCollections(): Promise<NavNode[]> {
  const [rows, links] = await Promise.all([
    prisma.collection.findMany({
      where: PUBLISHED,
      orderBy: { position: 'asc' },
      select: {
        id: true,
        handle: true,
        title: true,
        showInNav: true,
        parentLinks: { select: { parentId: true } },
      },
    }),
    prisma.productCollection.findMany({
      where: { product: PUBLISHED },
      select: { productId: true, collectionId: true },
    }),
  ]);

  const own = new Map<string, Set<string>>();
  for (const l of links) {
    const set = own.get(l.collectionId) ?? new Set<string>();
    set.add(l.productId);
    own.set(l.collectionId, set);
  }

  return rows.map((c) => {
    const products = new Set(own.get(c.id) ?? []);
    for (const child of rows) {
      if (!child.parentLinks.some((l) => l.parentId === c.id)) continue;
      for (const id of own.get(child.id) ?? []) products.add(id);
    }
    return {
      id: c.id,
      handle: c.handle,
      title: c.title,
      parentIds: c.parentLinks.map((l) => l.parentId),
      count: products.size,
      showInNav: c.showInNav,
    };
  });
}

/**
 * Collections for the mobile menu, parents first with their children's ids.
 *
 * A phone has no sidebar, so the menu is the only way to browse by collection.
 * Empty ones are left out: a link that leads to "no products" is worse than no
 * link, and the two that are empty today are meant to be filled later.
 */
export const getNavCollections = cache(async (): Promise<CollectionNode[]> => {
  const rows = await publishedCollections();
  const shown = rows.filter((c) => c.showInNav && c.count > 0);
  const ids = new Set(shown.map((c) => c.id));
  return shown.map(({ id, handle, title, count, parentIds }) => ({
    id,
    handle,
    title,
    count,
    // A child whose parents are hidden or empty has nothing to indent under,
    // so it stands at the top level rather than disappearing with them.
    parentIds: parentIds.filter((p) => ids.has(p)),
  }));
});

export const getCollectionByHandle = cache(async (handle: string) => {
  const c = await readCollection(handle);
  if (!c || c.status === 'ARCHIVED') return null;
  return c;
});

/**
 * One collection, from a database that may not have `seoIndex` yet.
 *
 * The column arrives with scripts/sql/add-newsletter.sql, and the code can
 * be deployed before somebody runs it. Without this, every collection page
 * on the site would answer with an error until they did — a far worse
 * failure than one setting being unavailable. "auto" is what the site did
 * before the column existed, so that is what it falls back to.
 *
 * Exported because the admin's own editor reads a collection the same way
 * and would break in the same place. The whole fallback can go once the
 * column is in place everywhere.
 */
export async function readCollection(handle: string) {
  try {
    return await prisma.collection.findUnique({ where: { handle } });
  } catch (err) {
    if ((err as { code?: string })?.code !== 'P2022') throw err;
    const rows = await prisma.$queryRaw<Record<string, unknown>[]>`
      SELECT * FROM collections WHERE handle = ${handle} LIMIT 1
    `;
    const row = rows[0];
    return row ? ({ ...row, seoIndex: 'auto' } as never) : null;
  }
}

/** Sidebar facets: every published collection plus its live product count. */
export const getCatalogFacets = cache(async () => {
  const [total, cols] = await Promise.all([
    prisma.product.count({ where: PUBLISHED }),
    publishedCollections(),
  ]);
  const ids = new Set(cols.map((c) => c.id));
  return {
    total,
    collections: cols.map((c) => ({
      id: c.id,
      handle: c.handle,
      title: c.title,
      count: c.count,
      parentIds: c.parentIds.filter((p) => ids.has(p)),
    })),
  };
});

export type CatalogQuery = {
  collection?: string;
  maxPrice?: number;
  sort?: string;
  q?: string;
  /** 'full-sub' | 'stock' — matched against the product badge. */
  fabric?: string[];
};

export async function getCatalog(query: CatalogQuery) {
  const where: Record<string, unknown> = { ...PUBLISHED };
  if (query.collection && query.collection !== 'all') {
    // A parent collection shows its sub-collections' products too, the way a
    // WordPress category page carries the posts of its subcategories.
    where.collections = {
      some: {
        collection: {
          OR: [
            { handle: query.collection },
            { parentLinks: { some: { parent: { handle: query.collection } } } },
          ],
        },
      },
    };
  }
  if (query.maxPrice) {
    // The price cap only narrows products that show a price. A quote-only
    // product shows no figure to filter by, so it must never be dropped by
    // one — the cap would otherwise remove it from the shelf for a number
    // the shopper cannot even see. Kept under AND because `where.OR` below
    // belongs to the fabric filter.
    where.AND = [{ OR: [{ showPrice: false }, { basePrice: { lte: query.maxPrice } }] }];
  }
  if (query.q) where.title = { contains: query.q };
  if (query.fabric?.length) {
    const map: Record<string, string> = { 'full-sub': 'Full sub', stock: 'Stock' };
    const terms = query.fabric.map((f) => map[f]).filter(Boolean);
    if (terms.length) where.OR = terms.map((t) => ({ badge: { contains: t } }));
  }

  const orderBy =
    query.sort === 'price-asc'
      ? { basePrice: 'asc' as const }
      : query.sort === 'price-desc'
        ? { basePrice: 'desc' as const }
        : query.sort === 'name-asc'
          ? { title: 'asc' as const }
          : query.sort === 'newest'
            ? { createdAt: 'desc' as const }
            : { position: 'asc' as const };

  const rows = await prisma.product.findMany({ where, orderBy, select: productSelect });
  return rows.map(toCard);
}

/** A product as a landing page sells it: with its whole bulk price list. */
export type OfferProduct = {
  id: string;
  handle: string;
  title: string;
  image: string | null;
  /** Each quantity step and what one costs at it, from the product's own tiers. */
  tiers: { label: string; price: number }[];
  /** The lowest of those prices: "Starting at". */
  from: number;
  showPrice: boolean;
  sellOnline: boolean;
};

/**
 * A collection's published products with their volume pricing worked out —
 * the same tiers, and the same arithmetic, the product page and the cart use
 * (lib/utils `tierPrice`), so the landing page can never quote a price the
 * checkout will not charge.
 */
export const getOfferProducts = cache(
  async (collectionHandle: string, limit = 12): Promise<OfferProduct[]> => {
    if (!collectionHandle) return [];
    const rows = await prisma.product.findMany({
      where: { ...PUBLISHED, collections: { some: { collection: { handle: collectionHandle } } } },
      orderBy: { position: 'asc' },
      take: Math.min(Math.max(Number(limit) || 12, 1), 24),
      select: {
        id: true,
        handle: true,
        title: true,
        basePrice: true,
        volumeTiers: true,
        showPrice: true,
        sellOnline: true,
        images: { select: { url: true }, orderBy: { position: 'asc' }, take: 1 },
      },
    });

    return rows.map((p) => {
      const base = Number(p.basePrice);
      const list = (p.volumeTiers as VolumeTier[] | null)?.length
        ? (p.volumeTiers as VolumeTier[])
        : DEFAULT_TIERS;
      const tiers = list
        .map((t) => ({ label: tierLabel(t), price: tierPrice(base, t) }))
        .filter((t) => t.price > 0);
      return {
        id: p.id,
        handle: p.handle,
        title: p.title,
        image: p.images[0]?.url ?? null,
        tiers,
        from: tiers.length ? Math.min(...tiers.map((t) => t.price)) : base,
        showPrice: p.showPrice,
        sellOnline: p.sellOnline,
      };
    });
  }
);

export const getPriceBounds = cache(async () => {
  // Only products that actually show a price can be filtered by one.
  const agg = await prisma.product.aggregate({
    where: { ...PUBLISHED, showPrice: true },
    _min: { basePrice: true },
    _max: { basePrice: true },
  });
  const min = Math.floor(Number(agg._min.basePrice ?? 0));
  const max = Math.ceil(Number(agg._max.basePrice ?? 250));
  return {
    min,
    max,
    /**
     * Whether a price slider would do anything. A catalogue that is entirely
     * priced by quote — or where every price is the same — otherwise offers a
     * "$0 to $0" control that cannot filter anything.
     */
    usable: agg._max.basePrice !== null && max > min,
  };
});

// ------------------------------------------------------------------ content

export const getPackages = cache(async (limit = 4): Promise<CardPackage[]> => {
  const rows = await prisma.teamPackage.findMany({
    where: PUBLISHED,
    orderBy: { position: 'asc' },
    take: limit,
  });
  return rows.map((p) => ({
    id: p.id,
    handle: p.handle,
    tag: p.tag,
    name: p.name,
    price: Number(p.price),
    note: p.note,
    items: (p.items as string[] | null) ?? [],
    imageUrl: p.imageUrl,
    highlight: p.highlight,
    showPrice: p.showPrice,
  }));
});

export const getReviews = cache(async (limit = 12): Promise<ReviewItem[]> => {
  const rows = await prisma.review.findMany({
    where: { published: true },
    orderBy: { position: 'asc' },
    take: limit,
  });
  return rows.map((r) => ({
    id: r.id,
    text: r.text,
    name: r.name,
    role: r.role,
    initials: r.initials,
    rating: r.rating,
    // Just the day, for the review markup; the page itself prints no date.
    date: r.createdAt.toISOString().slice(0, 10),
  }));
});

export const getFaqs = cache(async (group = 'home'): Promise<FaqItem[]> => {
  const rows = await prisma.faq.findMany({
    where: { group, published: true },
    orderBy: { position: 'asc' },
  });
  return rows.map((f) => ({ id: f.id, question: f.question, answer: f.answer }));
});

// ------------------------------------------------------------------ navigation & pages

/**
 * The menus, read once for every page rather than once per page. Empty menus
 * are the fallback: a header with no links still draws, where a failure here
 * would take down every page on the site at once.
 */
export const getNav = cache(
  shared('nav', ['nav'], readNav, { header: [], footerShop: [], footerCompany: [] })
);

async function readNav() {
  const rows = await prisma.navItem.findMany({ orderBy: { position: 'asc' } });
  const pick = (menu: string): NavLink[] =>
    rows
      .filter((r) => r.menu === menu)
      .map((r) => ({ id: r.id, label: r.label, href: r.href, newTab: r.newTab }));
  return {
    header: pick('header'),
    footerShop: pick('footer_shop'),
    footerCompany: pick('footer_company'),
  };
}

export const getPage = cache(async (slug: string) => {
  const page = await prisma.page.findUnique({ where: { slug } });
  if (!page || page.status !== 'PUBLISHED') return null;
  return page;
});

/** Used by the admin live preview — ignores publish status. */
export const getPageAnyStatus = cache(async (slug: string) => {
  return prisma.page.findUnique({ where: { slug } });
});
