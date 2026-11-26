import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { getAccessor } from '@/lib/auth';
import { redirectAwayIfMoved } from '@/lib/not-found';
import { prisma } from '@/lib/db';
import { getCatalogFacets, getCollectionByHandle } from '@/lib/queries';
import { CatalogView, type CatalogSearchParams } from '@/components/site/CatalogView';
import { BlockRenderer } from '@/components/blocks/Renderer';
import { PageHeaderBlock } from '@/components/blocks/sections';
import { JsonLd } from '@/components/site/JsonLd';
import {
  SITE_URL,
  breadcrumbLd,
  collectionRobots,
  pageDescription,
  pageTitle,
} from '@/lib/seo';
import { freshnessMeta } from '@/lib/schema';
import { getSettings } from '@/lib/settings';

export const revalidate = 120;

/**
 * The collection at this address, if this visitor may see it.
 *
 * Only a PUBLISHED collection is public. A DRAFT is how a new shelf is built
 * before it goes live, so it must not be reachable — or indexable — by anyone
 * but the staff building it, who see it as it will look. Checking who is
 * asking costs a cookie read and one lookup, and only ever for a draft.
 */
const visibleCollection = cache(async (handle: string) => {
  const c = await getCollectionByHandle(handle);
  if (!c) return null;
  if (c.status === 'PUBLISHED') return { collection: c, draft: false };
  return (await getAccessor()) ? { collection: c, draft: true } : null;
});

/*
 * No generateStaticParams here, unlike the product pages.
 *
 * This page reads searchParams — the sort, the price cap, the fabric filters —
 * and a route that both declares static params and reads the request cannot be
 * rendered: Next refuses with DYNAMIC_SERVER_USAGE and serves a 500. It is
 * rendered on demand instead and cached for the two minutes above, which is
 * what /collections (the same view, no params to declare) already does.
 */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}): Promise<Metadata> {
  const { handle } = await params;
  const [found, s, facets] = await Promise.all([
    visibleCollection(handle),
    getSettings(),
    // Already read once for every page and held; see lib/cache.ts.
    getCatalogFacets(),
  ]);
  if (!found) return {};
  const { collection: c, draft } = found;
  const stocked = facets.collections.find((f) => f.handle === handle)?.count ?? 0;
  // An empty list means the counts could not be read (a cold process with the
  // database at capacity falls back to []), not that every shelf is bare —
  // so it must not noindex every collection on the site for that request.
  const knownEmpty = facets.collections.length > 0 && stocked === 0;
  const title = pageTitle(c.seoTitle || c.title, s.siteName);
  // A collection with nothing written about it still needs a sentence, or
  // Google writes one out of whatever text the page happens to start with.
  const description = pageDescription(
    c.seoDescription,
    c.description,
    c.subtitle,
    `Custom ${c.title.trim().toLowerCase()} from ${s.siteName} — sublimated in-house, names and numbers included, free digital mockup in 24 hours.`
  );
  const banner = c.bannerUrl && !/^https?:/i.test(c.bannerUrl) ? `${SITE_URL}${c.bannerUrl}` : c.bannerUrl;

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `/collections/${handle}` },
    openGraph: {
      type: 'website',
      title,
      description,
      url: `/collections/${handle}`,
      images: banner ? [banner] : undefined,
    },
    twitter: {
      card: banner ? 'summary_large_image' : 'summary',
      title,
      description,
      images: banner ? [banner] : undefined,
    },
    /*
     * Whether this shelf asks to be listed.
     *
     * A draft is only ever seen by staff, and says so. Otherwise the shelf's
     * own setting decides: left on "auto" it reads the live count, so a
     * shelf with nothing on it stays out of search — an empty page is a thin
     * page and a visitor who lands on one sees nothing for sale — and
     * indexes itself again the moment a product is filed there, with nobody
     * having to remember a flag. "Always" and "never", set on the
     * collection's own screen, overrule that in either direction.
     */
    robots: draft
      ? { index: false, follow: false }
      : collectionRobots(c.seoIndex, knownEmpty ? 0 : 1),
    // The same two dates the page's structured data and the sitemap give.
    other: freshnessMeta(c),
  };
}

export default async function CollectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string }>;
  searchParams: Promise<CatalogSearchParams>;
}) {
  const [{ handle }, sp] = await Promise.all([params, searchParams]);
  const found = await visibleCollection(handle);
  if (!found) {
    await redirectAwayIfMoved(`/collections/${handle}`);
    notFound();
  }
  const { collection } = found;

  const blocks = Array.isArray(collection.blocks) ? collection.blocks : [];
  // Its own products plus those of its sub-collections: a parent collection
  // lists them all, so it is only an empty shelf when the children are empty too.
  const [stocked, parent] = await Promise.all([
    prisma.product.count({
      where: {
        status: 'PUBLISHED',
        collections: {
          some: {
            collection: {
              OR: [
                { id: collection.id },
                { parentLinks: { some: { parentId: collection.id } } },
              ],
            },
          },
        },
      },
    }),
    collection.parentId
      ? prisma.collection.findUnique({
          where: { id: collection.parentId },
          select: { handle: true, title: true },
        })
      : null,
  ]);

  // A collection that holds no products but has sections of its own is a
  // landing page — a choice of what to look at next. Showing it as a catalogue
  // would greet people with "nothing matches those filters" and a price slider
  // for an empty shelf.
  if (stocked === 0 && blocks.length > 0) {
    return (
      <>
        <PageHeaderBlock
          p={{
            eyebrow: collection.subtitle ?? '',
            heading: collection.title,
            body: collection.description ?? '',
            image: collection.bannerUrl ?? '',
            showBreadcrumb: true,
          }}
          breadcrumb={[
            { label: 'Home', href: '/' },
            { label: 'Collections', href: '/collections' },
            ...(parent ? [{ label: parent.title, href: `/collections/${parent.handle}` }] : []),
            { label: collection.title },
          ]}
        />
        <BlockRenderer blocks={blocks} />
        {/* The catalogue view emits its own trail; this branch is not one. */}
        <JsonLd
          data={breadcrumbLd([
            { name: 'Home', path: '/' },
            { name: 'Collections', path: '/collections' },
            ...(parent ? [{ name: parent.title, path: `/collections/${parent.handle}` }] : []),
            { name: collection.title.trim(), path: `/collections/${handle}` },
          ])}
        />
      </>
    );
  }

  return (
    <>
      <CatalogView
        handle={handle}
        title={collection.title}
        intro={collection.description || collection.subtitle}
        banner={collection.bannerUrl}
        bodyCopy={collection.bodyCopy}
        createdAt={collection.createdAt}
        updatedAt={collection.updatedAt}
        searchParams={sp}
      />
      {collection.blocks ? <BlockRenderer blocks={collection.blocks} /> : null}
      <JsonLd
        data={breadcrumbLd([
          { name: 'Home', path: '/' },
          { name: 'Collections', path: '/collections' },
          ...(parent ? [{ name: parent.title, path: `/collections/${parent.handle}` }] : []),
          { name: collection.title.trim(), path: `/collections/${handle}` },
        ])}
      />
    </>
  );
}
