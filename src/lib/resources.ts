import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from './db';
import { slugify, storeTimeToDate } from './utils';

/**
 * Declarative admin resource map. One config per Shopify-style object; the
 * generic CRUD handler in /api/admin/[...path] drives everything from here.
 */

export type ResourceConfig = {
  model: keyof typeof prisma;
  /** fields accepted from the client on create/update */
  fields: string[];
  /** field that must be unique + slugified (handle / slug / key) */
  slugField?: string;
  /** source field the slug is derived from when blank */
  slugFrom?: string;
  defaultOrder: Record<string, 'asc' | 'desc'>;
  include?: Record<string, unknown>;
  /** paths to revalidate after a write */
  revalidate: (row: Record<string, any>) => string[];
  /** numeric fields that must be coerced */
  decimals?: string[];
  ints?: string[];
  bools?: string[];
  jsons?: string[];
  /** datetime-local fields, read as a US Eastern wall clock */
  dates?: string[];
  /** rows that must never be deleted */
  protectedWhen?: (row: Record<string, any>) => boolean;
  searchFields?: string[];
};

export const RESOURCES: Record<string, ResourceConfig> = {
  products: {
    model: 'product',
    fields: [
      'handle',
      'title',
      'subtitle',
      'description',
      'basePrice',
      'compareAt',
      'badge',
      'categoryLabel',
      'status',
      'featured',
      'position',
      'sku',
      'showPrice',
      'askTeamName',
      'askNumber',
      'sellOnline',
      'sports',
      'colorways',
      'sizes',
      'defaultQty',
      'volumeTiers',
      'specs',
      'trustPoints',
      'seoTitle',
      'seoDescription',
    ],
    slugField: 'handle',
    slugFrom: 'title',
    defaultOrder: { position: 'asc' },
    include: {
      images: { orderBy: { position: 'asc' } },
      collections: { include: { collection: { select: { id: true, title: true, handle: true } } } },
    },
    decimals: ['basePrice', 'compareAt'],
    ints: ['position'],
    bools: ['featured', 'showPrice', 'askTeamName', 'askNumber', 'sellOnline'],
    jsons: ['sports', 'colorways', 'sizes', 'defaultQty', 'volumeTiers', 'specs', 'trustPoints'],
    revalidate: (r) => ['/', '/collections', `/products/${r.handle}`],
    searchFields: ['title', 'handle', 'sku'],
  },

  collections: {
    model: 'collection',
    fields: [
      'handle',
      'title',
      'subtitle',
      'description',
      'bannerUrl',
      'thumbUrl',
      'status',
      'position',
      'showInNav',
      'parentId',
      'bodyCopy',
      'seoTitle',
      'seoDescription', 'seoIndex',
      'blocks',
    ],
    slugField: 'handle',
    slugFrom: 'title',
    defaultOrder: { position: 'asc' },
    include: { _count: { select: { products: true } } },
    ints: ['position'],
    bools: ['showInNav'],
    jsons: ['blocks'],
    revalidate: (r) => ['/', '/collections', `/collections/${r.handle}`],
    searchFields: ['title', 'handle'],
  },

  pages: {
    model: 'page',
    fields: [
      'slug',
      'title',
      'blocks',
      'status',
      'showInNav',
      'navLabel',
      'position',
      'seoTitle',
      'seoDescription',
      'ogImage',
    ],
    slugField: 'slug',
    slugFrom: 'title',
    defaultOrder: { position: 'asc' },
    ints: ['position'],
    bools: ['showInNav'],
    jsons: ['blocks'],
    protectedWhen: (r) => Boolean(r.isSystem),
    revalidate: (r) => (r.slug === 'home' ? ['/'] : [`/${r.slug}`]),
    searchFields: ['title', 'slug'],
  },

  packages: {
    model: 'teamPackage',
    fields: [
      'handle',
      'tag',
      'name',
      'price',
      'note',
      'items',
      'imageUrl',
      'highlight',
      'showPrice',
      'position',
      'status',
    ],
    slugField: 'handle',
    slugFrom: 'name',
    defaultOrder: { position: 'asc' },
    decimals: ['price'],
    ints: ['position'],
    bools: ['highlight', 'showPrice'],
    jsons: ['items'],
    revalidate: () => ['/', '/team-packages'],
    searchFields: ['name', 'tag'],
  },

  reviews: {
    model: 'review',
    fields: ['text', 'name', 'role', 'initials', 'rating', 'published', 'position'],
    defaultOrder: { position: 'asc' },
    ints: ['rating', 'position'],
    bools: ['published'],
    revalidate: () => ['/'],
    searchFields: ['name', 'text'],
  },

  faqs: {
    model: 'faq',
    fields: ['question', 'answer', 'group', 'published', 'position'],
    defaultOrder: { position: 'asc' },
    ints: ['position'],
    bools: ['published'],
    revalidate: () => ['/'],
    searchFields: ['question'],
  },

  discounts: {
    model: 'discount',
    fields: [
      'code',
      'label',
      'kind',
      'value',
      'scope',
      'targets',
      'minSubtotal',
      'usageLimit',
      'perEmailLimit',
      'startsAt',
      'endsAt',
      'active',
      'note',
    ],
    decimals: ['value', 'minSubtotal'],
    ints: ['usageLimit', 'perEmailLimit'],
    bools: ['active'],
    jsons: ['targets'],
    dates: ['startsAt', 'endsAt'],
    defaultOrder: { createdAt: 'desc' },
    include: { _count: { select: { uses: true } } },
    revalidate: () => [],
    searchFields: ['code', 'label'],
  },

  redirects: {
    model: 'redirect',
    fields: ['from', 'to', 'kind', 'active', 'note'],
    defaultOrder: { createdAt: 'desc' },
    bools: ['active'],
    /*
     * A rule is read out of the render that failed to find the page, and that
     * render is cached like any other. Clearing the old address is what makes
     * a rule take effect at once rather than whenever the cache next turns
     * over — and what makes switching one off stop it at once.
     */
    revalidate: (r) => (r.from ? [String(r.from)] : []),
    searchFields: ['from', 'to', 'note'],
  },

  nav: {
    model: 'navItem',
    fields: ['menu', 'label', 'href', 'position', 'newTab'],
    defaultOrder: { position: 'asc' },
    ints: ['position'],
    bools: ['newTab'],
    revalidate: () => ['/'],
    searchFields: ['label', 'href'],
  },

  media: {
    model: 'media',
    fields: ['alt', 'folder'],
    defaultOrder: { createdAt: 'desc' },
    revalidate: () => [],
    searchFields: ['filename', 'alt'],
  },

  quotes: {
    model: 'quoteRequest',
    fields: ['status', 'adminNotes'],
    defaultOrder: { createdAt: 'desc' },
    include: { product: { select: { title: true, handle: true } } },
    revalidate: () => [],
    searchFields: ['team', 'name', 'email', 'reference'],
  },

  contacts: {
    model: 'contactMessage',
    fields: ['status'],
    defaultOrder: { createdAt: 'desc' },
    revalidate: () => [],
    searchFields: ['name', 'email', 'subject'],
  },

  stores: {
    model: 'teamStore',
    fields: [
      'slug',
      'name',
      'intro',
      'logoUrl',
      'heroUrl',
      'accent',
      'status',
      'opensAt',
      'closesAt',
      'passcode',
      'shipNote',
      'contactNote',
      'seoTitle',
      'seoDescription',
    ],
    dates: ['opensAt', 'closesAt'],
    slugField: 'slug',
    slugFrom: 'name',
    defaultOrder: { createdAt: 'desc' },
    // A store lives at the site root, so its own page and the home page (which
    // may link to it) both need refreshing.
    revalidate: (row) => ['/', `/${row.slug}`],
    searchFields: ['name', 'slug'],
  },

  storeCategories: {
    model: 'storeCategory',
    fields: ['storeId', 'name', 'position'],
    defaultOrder: { position: 'asc' },
    ints: ['position'],
    include: { store: { select: { slug: true } } },
    revalidate: (row) => (row.store?.slug ? [`/${row.store.slug}`] : []),
    searchFields: ['name'],
  },

  storeItems: {
    model: 'teamStoreItem',
    fields: [
      'storeId',
      'categoryId',
      'name',
      'category',
      'description',
      'price',
      'images',
      'sizes',
      'options',
      'allowName',
      'namePrice',
      'allowNumber',
      'numberPrice',
      'position',
      'status',
    ],
    defaultOrder: { position: 'asc' },
    decimals: ['price', 'namePrice', 'numberPrice'],
    ints: ['position'],
    bools: ['allowName', 'allowNumber'],
    jsons: ['images', 'sizes', 'options'],
    include: { store: { select: { slug: true, name: true } } },
    revalidate: (row) => (row.store?.slug ? [`/${row.store.slug}`] : []),
    searchFields: ['name', 'category'],
  },

  storeOrders: {
    model: 'storeOrder',
    // Orders are created by the checkout, never by hand: only fulfilment
    // fields can be edited here.
    fields: ['status', 'notes'],
    defaultOrder: { createdAt: 'desc' },
    include: {
      store: { select: { slug: true, name: true } },
      items: true,
    },
    revalidate: () => [],
    searchFields: ['reference', 'invoiceNumber', 'customerName', 'email'],
  },

  shopOrders: {
    model: 'shopOrder',
    // Orders come from the checkout, never by hand: only fulfilment fields
    // can be edited here.
    fields: ['status', 'notes'],
    defaultOrder: { createdAt: 'desc' },
    include: { items: true },
    revalidate: () => [],
    searchFields: ['reference', 'customerName', 'email'],
  },

  invoicePayments: {
    model: 'invoicePayment',
    // Payments are created by the pay page, never by hand: only the status
    // can be changed here, to record a refund.
    fields: ['status'],
    defaultOrder: { createdAt: 'desc' },
    revalidate: () => [],
    searchFields: ['reference', 'invoiceNumber', 'customerName', 'email'],
  },

  subscribers: {
    model: 'subscriber',
    // Status is the only thing worth changing by hand: taking somebody off
    // the list, or putting them back when they have asked to be.
    fields: ['status', 'name'],
    defaultOrder: { createdAt: 'desc' },
    revalidate: () => [],
    searchFields: ['email', 'name'],
  },

  campaigns: {
    model: 'campaign',
    fields: ['name', 'subject', 'preheader', 'status', 'scheduledAt', 'fromName', 'fromEmail', 'replyTo', 'blocks', 'html', 'audience'],
    jsons: ['blocks', 'audience'],
    defaultOrder: { createdAt: 'desc' },
    revalidate: () => [],
    searchFields: ['name', 'subject'],
  },

  users: {
    model: 'user',
    fields: ['email', 'name', 'role', 'permissions'],
    jsons: ['permissions'],
    defaultOrder: { createdAt: 'asc' },
    revalidate: () => [],
    searchFields: ['name', 'email'],
  },
};

/** Coerces incoming JSON into Prisma-shaped data using the resource config. */
export function coerce(cfg: ResourceConfig, input: Record<string, unknown>) {
  const data: Record<string, unknown> = {};
  for (const key of cfg.fields) {
    if (!(key in input)) continue;
    let v = input[key];

    if (cfg.decimals?.includes(key)) {
      if (v === '' || v === null || v === undefined) {
        data[key] = null;
        continue;
      }
      const n = Number(v);
      if (!Number.isFinite(n)) throw new Error(`${key} must be a number`);
      data[key] = n;
      continue;
    }

    if (cfg.ints?.includes(key)) {
      data[key] = v === '' || v === null || v === undefined ? 0 : Math.trunc(Number(v) || 0);
      continue;
    }

    if (cfg.bools?.includes(key)) {
      data[key] = v === true || v === 'true' || v === 1 || v === '1';
      continue;
    }

    if (cfg.dates?.includes(key)) {
      if (v === '' || v === null || v === undefined) {
        data[key] = null;
        continue;
      }
      // A datetime-local field sends `2026-09-20T12:00` with no zone. Handing
      // that to Prisma stores it as UTC, so a store set to close at noon would
      // shut at 8am Eastern; read it on the store clock instead.
      const d = typeof v === 'string' ? storeTimeToDate(v) : new Date(v as string);
      if (!d || Number.isNaN(d.getTime())) throw new Error(`${key} is not a valid date`);
      data[key] = d;
      continue;
    }

    if (cfg.jsons?.includes(key)) {
      if (typeof v === 'string') {
        try {
          v = JSON.parse(v);
        } catch {
          throw new Error(`${key} is not valid JSON`);
        }
      }
      data[key] = v ?? null;
      continue;
    }

    if (typeof v === 'string') {
      data[key] = v.trim() === '' && key !== 'description' ? null : v;
      continue;
    }

    data[key] = v;
  }

  // A required text column will not take null, and an empty box on a form is
  // the ordinary way to arrive at one.
  const required = requiredStrings(cfg.model as string);
  for (const key of Object.keys(data)) {
    if (data[key] === null && required.has(key)) data[key] = '';
  }

  return data;
}

/**
 * The text columns of a model that will not accept null, asked of Prisma
 * rather than listed here by hand.
 *
 * There used to be a list of field names in `coerce`, and it had to be
 * remembered every time a required text column was added anywhere. Campaigns
 * are what it cost when it wasn't: a campaign is created with an empty
 * subject, an empty box becomes null on the way through, and "New campaign"
 * answered 500 on a screen that had just been built.
 *
 * Prisma already knows which columns those are. Read once per model and kept,
 * because the schema cannot change while the process is running.
 */
const requiredByModel = new Map<string, Set<string>>();

function requiredStrings(model: string): Set<string> {
  const known = requiredByModel.get(model);
  if (known) return known;

  const meta = Prisma.dmmf.datamodel.models.find(
    (m) => m.name.toLowerCase() === model.toLowerCase()
  );
  const fields = new Set(
    (meta?.fields ?? [])
      .filter((f) => f.kind === 'scalar' && f.type === 'String' && f.isRequired && !f.isList)
      .map((f) => f.name)
  );
  requiredByModel.set(model, fields);
  return fields;
}

/** Ensures the slug/handle is present, slugified and unique. */
export async function ensureSlug(
  cfg: ResourceConfig,
  data: Record<string, unknown>,
  currentId?: string
) {
  if (!cfg.slugField) return;
  const field = cfg.slugField;
  const source = String(data[field] || data[cfg.slugFrom ?? 'title'] || '').trim();
  if (!source) return;

  let candidate = slugify(source);
  if (!candidate) candidate = 'item';

  const model = prisma[cfg.model] as unknown as {
    findFirst: (a: unknown) => Promise<{ id: string } | null>;
  };

  let suffix = 1;
  let unique = candidate;
  // Loop is bounded by the number of existing collisions.
  for (;;) {
    const clash = await model.findFirst({
      where: { [field]: unique, ...(currentId ? { NOT: { id: currentId } } : {}) },
      select: { id: true },
    });
    if (!clash) break;
    suffix += 1;
    unique = `${candidate}-${suffix}`;
  }
  data[field] = unique;
}
