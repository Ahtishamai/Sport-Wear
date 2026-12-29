import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { LANDING_PREFIX } from '@/lib/landing';
import { redirectAwayIfMoved } from '@/lib/not-found';
import { prisma } from '@/lib/db';
import { getPage } from '@/lib/queries';
import { getSettings } from '@/lib/settings';
import { BlockRenderer } from '@/components/blocks/Renderer';
import { getTeamStore, getStoreSlugs } from '@/lib/store-queries';
import { StoreFront } from '@/components/store/StoreFront';
import { JsonLd } from '@/components/site/JsonLd';
import { breadcrumbLd, pageDescription, pageTitle } from '@/lib/seo';
import { faqGroupsIn, faqPageLd, freshnessMeta, webPageLd } from '@/lib/schema';

export const revalidate = 300;

const RESERVED = new Set([
  'home',
  'collections',
  'products',
  'team-packages',
  'account',
  'cart',
  'checkout',
  'admin',
  'api',
]);

export async function generateStaticParams() {
  try {
    const pages = await prisma.page.findMany({
      where: { status: 'PUBLISHED' },
      select: { slug: true },
    });
    const stores = await getStoreSlugs();
    return [...pages.map((p) => p.slug), ...stores]
      .filter((slug) => !RESERVED.has(slug) && !slug.startsWith(LANDING_PREFIX))
      .map((slug) => ({ slug }));
  } catch {
    return [];
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [page, s] = await Promise.all([getPage(slug), getSettings()]);
  if (!page) {
    const store = await getTeamStore(slug);
    if (!store) return {};
    return {
      title: store.seoTitle || `${store.header.name} team store`,
      description:
        store.seoDescription ||
        `Order ${store.header.name} custom uniforms and team apparel online.`,
      alternates: { canonical: `/${slug}` },
      robots: { index: false, follow: true },
    };
  }
  const title = pageTitle(page.seoTitle || page.title, s.siteName);
  const description = pageDescription(page.seoDescription, s.defaultSeoDescription);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `/${slug}` },
    openGraph: { title, description, images: page.ogImage ? [page.ogImage] : undefined },
    // The same two dates the page's structured data and the sitemap give.
    other: freshnessMeta(page),
  };
}

export default async function CmsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (RESERVED.has(slug)) notFound();
  // An ad landing page's CMS slug is lp-x, and it lives at /x in its own
  // stripped-down frame. Its slug address (the admin's "View" link) goes there.
  if (slug.startsWith(LANDING_PREFIX) && slug.length > LANDING_PREFIX.length) {
    redirect(`/${slug.slice(LANDING_PREFIX.length)}`);
  }

  const page = await getPage(slug);

  // A slug with no CMS page may belong to a team store, which lives at the
  // root so teams can be given a short link such as /mid-illini-bandits.
  if (!page) {
    const store = await getTeamStore(slug);
    if (!store) {
      await redirectAwayIfMoved(`/${slug}`);
      notFound();
    }
    return <StoreFront store={store.header} items={store.items} sections={store.sections} />;
  }

  /*
   * The questions this page answers, gathered from every FAQ block on it and
   * marked up once. Without this the dedicated FAQ page was the one page on
   * the site whose questions a search engine could not read as questions.
   */
  const groups = faqGroupsIn(page.blocks);
  const faqLd = groups.length
    ? faqPageLd(
        `/${slug}`,
        await prisma.faq.findMany({
          where: { group: { in: groups }, published: true },
          orderBy: { position: 'asc' },
          select: { question: true, answer: true },
        })
      )
    : null;

  return (
    <>
      <BlockRenderer
        blocks={page.blocks}
        context={{ breadcrumb: [{ label: 'Home', href: '/' }, { label: page.title }] }}
      />
      <JsonLd
        data={webPageLd({
          path: `/${slug}`,
          name: page.title,
          description: page.seoDescription,
          createdAt: page.createdAt,
          updatedAt: page.updatedAt,
        })}
      />
      {faqLd && <JsonLd data={faqLd} />}
      <JsonLd
        data={breadcrumbLd([
          { name: 'Home', path: '/' },
          { name: page.title, path: `/${slug}` },
        ])}
      />
    </>
  );
}
