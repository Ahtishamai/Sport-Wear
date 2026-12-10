import Link from 'next/link';
import Image from 'next/image';
import { HeroSlider, type HeroSlide } from './HeroSlider';
import { RandomPick } from './RandomPick';
import { cn } from '@/lib/utils';
import { illustrationFor, isVector } from '@/lib/illustrations';
import { Icon } from '@/components/site/Icon';
import { QuoteButton } from '@/components/site/QuoteButton';
import { JsonLd } from '@/components/site/JsonLd';
import { reviewedBusinessLd } from '@/lib/schema';
import {
  BG_CLASS,
  edImage,
  edText,
  Eyebrow,
  ImagePlaceholder,
  PackageCard,
  PhotoTile,
  ProductCatalogCard,
  ProductPlateCard,
  RichText,
  Section,
  SectionHeading,
  type Bg,
  type CardPackage,
  type CardProduct,
} from './primitives';

type P = Record<string, any>;
type TileP = React.ComponentProps<typeof PhotoTile>;

/** Every block component receives the id of the block it is rendering, so its
 *  text and images can be edited in place on the live site. */
export type BlockComponentProps = { p: P; bid?: string; priority?: boolean };

// -------------------------------------------------------------------- hero

export function HeroBlock({ p, bid, priority }: BlockComponentProps) {
  // Both fields are lists, so the hero takes as many buttons as are added
  // rather than only the first of each.
  const primary: { label?: string; href?: string }[] = Array.isArray(p.primary) ? p.primary : [];
  const secondary: { label?: string; href?: string }[] = Array.isArray(p.secondary)
    ? p.secondary
    : [];
  const height = Math.max(380, Number(p.height) || 720);

  // The block's own photo is the first slide; `slides` adds more photos. The
  // words are the block's and do not change between them.
  const extra = (Array.isArray(p.slides) ? p.slides : []).filter((s: any) => s?.image);
  const slides: HeroSlide[] = [
    { image: p.image, path: 'image' },
    ...extra.map((s: any, i: number) => ({ image: s.image, path: `slides.${i}.image` })),
  ];

  return (
    <HeroSlider
      slides={slides}
      bid={bid}
      badge={p.badge}
      heading={p.heading}
      body={p.body}
      height={height}
      seconds={Math.max(2, Number(p.slideSeconds) || 6)}
      parallax={p.parallax !== false}
      priority={priority}
    >
      <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-3.5 md:mt-8">
        {primary.map((b, i) =>
          b?.label ? (
            <CtaLink
              key={`p-${i}`}
              href={b.href}
              className="btn btn-yellow btn-lg w-full sm:w-auto"
              bid={bid}
              path={`primary.${i}.label`}
            >
              {b.label}
            </CtaLink>
          ) : null
        )}
        {secondary.map((b, i) =>
          b?.label ? (
            <CtaLink
              key={`s-${i}`}
              href={b.href}
              className="btn btn-ghost-light btn-lg w-full sm:w-auto"
              bid={bid}
              path={`secondary.${i}.label`}
            >
              {b.label}
            </CtaLink>
          ) : null
        )}
      </div>

      {p.proof && (
        <div className="mt-7 flex items-center gap-3 md:mt-8">
          <span className="text-[15px] tracking-[1px] text-brand" aria-hidden="true">
            ★★★★★
          </span>
          <span className="text-[14px] font-semibold text-white" {...edText(bid, 'proof')}>
            {p.proof}
          </span>
        </div>
      )}
    </HeroSlider>
  );
}

export function PageHeaderBlock({
  p,
  bid,
  breadcrumb,
}: BlockComponentProps & { breadcrumb?: { label: string; href?: string }[] }) {
  const dark = p.theme === 'dark';
  return (
    <section
      data-reveal-root
      className={cn(
        'gutter border-b',
        dark ? 'border-transparent bg-ink text-white' : 'border-hairline bg-surface text-ink'
      )}
      style={{ paddingTop: dark ? 56 : 36, paddingBottom: dark ? 60 : 44 }}
    >
      {p.showBreadcrumb !== false && breadcrumb && breadcrumb.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-4">
          {/*
            The crumbs took the light theme's grey whatever the header was
            set to, so on a dark header they were grey on near black. Only
            the last one, which is not a link, had been given a colour that
            worked there.
          */}
          <ol
            className={cn(
              'flex flex-wrap items-center gap-1.5 text-[13px] font-medium',
              dark ? 'text-ondark-3' : 'text-muted'
            )}
          >
            {breadcrumb.map((b, i) => (
              <li key={i} className="flex items-center gap-1.5">
                {b.href ? (
                  <Link
                    href={b.href}
                    className={cn('transition-colors', dark ? 'hover:text-white' : 'hover:text-ink')}
                  >
                    {b.label}
                  </Link>
                ) : (
                  <span className={dark ? 'text-ondark-2' : undefined}>{b.label}</span>
                )}
                {i < breadcrumb.length - 1 && <span aria-hidden="true">/</span>}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <Eyebrow onDark={dark} bid={bid} path="eyebrow">
        {p.eyebrow}
      </Eyebrow>
      <h1
        className="h-display"
        style={{ fontSize: 'clamp(26px,3vw,40px)', lineHeight: 0.98 }}
        {...edText(bid, 'heading')}
      >
        {p.heading}
      </h1>
      {p.body && (
        <p
          {...edText(bid, 'body')}
          className={cn(
            'mt-5 max-w-[720px] text-[17px] leading-relaxed md:text-[18px]',
            dark ? 'text-ondark-2' : 'text-body'
          )}
        >
          {p.body}
        </p>
      )}
      {p.image && (
        <div
          className="zoom-wrap relative mt-9 w-full bg-plate"
          style={{ height: 'clamp(200px,22vw,280px)' }}
          {...edImage(bid, 'image')}
        >
          <Image src={p.image} alt="" fill sizes="100vw" className="object-cover" />
        </div>
      )}
    </section>
  );
}

// -------------------------------------------------------------------- proof

/**
 * The USP strip. Sits in its own padded band rather than welded to the hero,
 * with real gaps between cells and a compact type scale so it reads as a
 * supporting row instead of competing with the headline.
 */
export function StatStripBlock({ p, bid }: BlockComponentProps) {
  const items: P[] = p.items ?? [];
  if (!items.length) return null;

  return (
    <section
      data-reveal-root
      className={cn(
        BG_CLASS[(p.background as Bg) ?? 'white'],
        'gutter py-8 md:py-11'
      )}
    >
      <div className="grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4">
        {items.map((s, i) => (
          <div
            key={i}
            className={cn(
              'border px-4 py-4 text-center md:px-5 md:py-5 lg:text-left',
              s.highlight ? 'border-brand bg-brand' : 'border-hairline bg-white'
            )}
          >
            <div
              className="font-display text-[22px] font-black leading-none md:text-[26px]"
              data-count={s.count ? String(s.count) : undefined}
              data-suffix={s.suffix || undefined}
              {...edText(bid, `items.${i}.value`)}
            >
              {s.value}
            </div>
            <div
              className="mt-2 text-[10px] font-semibold uppercase leading-snug tracking-[.1em] md:text-[11px]"
              style={{ color: s.highlight ? '#5C4E00' : '#6B6D74' }}
              {...edText(bid, `items.${i}.label`)}
            >
              {s.label}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * How many cells to put on a row so the rows come out even.
 *
 * Fitting as many as will go leaves a ragged last row — eight figures across
 * six columns is six and then two, with a gap where the other four would be.
 * Splitting them evenly instead (four and four) fills every row.
 */
function evenColumns(count: number, max = 4) {
  if (count <= max) return count;
  return Math.ceil(count / Math.ceil(count / max));
}

/** Free-form stat grid — any number of cells, used for "By the numbers". */
export function NumbersGridBlock({ p, bid }: BlockComponentProps) {
  const items: P[] = p.items ?? [];
  if (!items.length) return null;
  const onDark = p.background === 'ink';
  const cols = Number(p.columns) > 0 ? Math.min(Number(p.columns), items.length) : evenColumns(items.length);
  return (
    <Section background={(p.background as Bg) ?? 'ink'}>
      <SectionHeading
        eyebrow={p.eyebrow}
        heading={p.heading}
        body={p.body}
        align={p.align ?? 'center'}
        onDark={onDark}
        bid={bid}
      />
      {/*
        Flexible cells rather than a fixed grid: a row that is short of cells
        stretches to fill the width, so there is never an empty square.
      */}
      <div
        className="cell-row border border-hairline/20"
        style={
          {
            '--cells': cols,
            '--cells-sm': Math.min(2, cols),
            '--cells-md': Math.min(3, cols),
            background: onDark ? 'rgba(255,255,255,.14)' : '#E6E6E2',
          } as React.CSSProperties
        }
      >
        {items.map((s, i) => (
          <div
            key={i}
            className={cn('px-6 py-8 text-center', onDark ? 'bg-ink' : 'bg-white')}
          >
            <div
              className={cn(
                'font-display text-[34px] font-black leading-none md:text-[40px]',
                onDark ? 'text-brand' : 'text-ink'
              )}
              data-count={s.count ? String(s.count) : undefined}
              data-suffix={s.suffix || undefined}
              {...edText(bid, `items.${i}.value`)}
            >
              {s.value}
            </div>
            <div
              className={cn(
                'mt-3 text-[13px] font-semibold leading-snug',
                onDark ? 'text-ondark-2' : 'text-body'
              )}
              {...edText(bid, `items.${i}.label`)}
            >
              {s.label}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

export function MarqueeBlock({ p }: BlockComponentProps) {
  const items: string[] = p.items ?? [];
  if (!items.length) return null;
  const row = [...items, ...items];
  return (
    <section className="overflow-hidden border-b border-hairline bg-white py-4">
      <div
        data-marquee
        className="animate-marq flex w-max items-center gap-6 whitespace-nowrap"
        style={{ animationDuration: `${Number(p.speed) || 28}s` }}
      >
        {row.map((t, i) => (
          <span key={i} className="flex items-center gap-6">
            <span className="text-[13px] font-semibold uppercase tracking-[.2em] text-faint">
              {t}
            </span>
            <span aria-hidden="true" className="text-brand">
              ✦
            </span>
          </span>
        ))}
      </div>
    </section>
  );
}

export type ReviewItem = {
  id: string;
  text: string;
  name: string;
  role: string;
  initials: string;
  rating: number;
  /** The day it was left, as YYYY-MM-DD, for the review markup below. */
  date?: string;
};

export function ReviewsBlock({
  p,
  bid,
  reviews,
  siteName = 'this shop',
}: BlockComponentProps & { reviews: ReviewItem[]; siteName?: string }) {
  if (!reviews.length) return null;
  const row = [...reviews, ...reviews];

  /*
   * The rating search engines are shown is the rating printed below.
   *
   * Worked out from these reviews, on the page that carries them, every time
   * it renders — so it cannot drift from what a visitor reads, and deleting
   * a review in the admin changes both at once. Marking up a number that
   * nothing on the page supports is what earns a manual penalty.
   *
   * It is attached to the business, which is what these reviews are about:
   * a rating on its own belongs to nothing, and a search engine can do
   * nothing with it. The @id is the one the site layout declares, so the
   * shop's name, address and rating are read as one business. The reviews
   * themselves go with it, because the page prints them too.
   */
  return (
    <section data-reveal-root className="overflow-hidden bg-white py-[76px] md:py-[88px]">
      <JsonLd
        data={reviewedBusinessLd(
          siteName,
          reviews.map((r) => ({ text: r.text, name: r.name, rating: r.rating, date: r.date }))
        )}
      />
      <div className="gutter mb-10 text-center">
        <Eyebrow bid={bid} path="eyebrow">
          {p.eyebrow}
        </Eyebrow>
        {p.heading && (
          <h2 className="h-section" {...edText(bid, 'heading')}>
            {p.heading}
          </h2>
        )}
        {p.ratingLine && (
          <p className="mt-4 flex flex-wrap items-center justify-center gap-2.5 text-[15px] font-medium text-body">
            <span className="tracking-[1px] text-gold" aria-hidden="true">
              ★★★★★
            </span>
            <span {...edText(bid, 'ratingLine')}>{p.ratingLine}</span>
          </p>
        )}
      </div>
      <div className="marquee-mask pause-on-hover overflow-hidden">
        <div
          data-marquee
          className="animate-revscroll flex w-max gap-5"
          style={{ animationDuration: `${Number(p.speed) || 46}s` }}
        >
          {row.map((r, i) => (
            <article
              key={`${r.id}-${i}`}
              className="w-[360px] shrink-0 border border-hairline bg-white px-7 py-[30px] shadow-review"
            >
              <div className="flex items-start justify-between">
                <span className="tracking-[1px] text-gold" aria-hidden="true">
                  {'★'.repeat(r.rating || 5)}
                </span>
                <span
                  aria-hidden="true"
                  className="font-display text-[40px] font-black leading-none"
                  style={{ color: 'rgba(255,209,0,.55)' }}
                >
                  &rdquo;
                </span>
              </div>
              <p className="mt-4 text-[16px] leading-[1.65] text-quote">{r.text}</p>
              <div className="mt-6 flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-brand">
                  {r.initials}
                </span>
                <span>
                  <span className="block text-[14px] font-bold">{r.name}</span>
                  <span className="block text-[12px] text-muted">{r.role}</span>
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

// -------------------------------------------------------------------- commerce

export function FeaturedTilesBlock({ p, bid }: BlockComponentProps) {
  const tiles: P[] = p.tiles ?? [];
  const [a, b, c, d] = tiles;
  return (
    <Section>
      <SectionHeading heading={p.heading} align={p.align ?? 'center'} bid={bid} />
      <div className="grid gap-3 lg:grid-cols-3">
        {a && <PhotoTile {...(a as TileP)} height={680} priority bid={bid} ep="tiles.0" />}
        {b && <PhotoTile {...(b as TileP)} height={680} bid={bid} ep="tiles.1" />}
        <div className="grid gap-3">
          {c && <PhotoTile {...(c as TileP)} height={334} bid={bid} ep="tiles.2" />}
          {d && <PhotoTile {...(d as TileP)} height={334} bid={bid} ep="tiles.3" />}
        </div>
      </div>
    </Section>
  );
}

export function TileGroupsBlock({ p, bid }: BlockComponentProps) {
  const groups: P[] = p.groups ?? [];
  /*
   * Two groups stand side by side; one group has the page to itself.
   *
   * The block was written when there were always two, so a single group was
   * pinned to the left half and the right half of the row was simply empty —
   * which is what deleting "For Players" left behind. On its own, a group
   * spreads its tiles across the full width instead.
   */
  const alone = groups.length === 1;
  return (
    <Section>
      <div className={cn('grid gap-11', !alone && 'lg:grid-cols-2')}>
        {groups.map((g, i) => (
          <div key={i}>
            <h2 className="h-section mb-7" {...edText(bid, `groups.${i}.heading`)}>
              {g.heading}
            </h2>
            <div className={cn('grid gap-3 sm:grid-cols-2', alone && 'lg:grid-cols-4')}>
              {(g.tiles ?? []).map((t: P, j: number) => (
                <PhotoTile
                  key={j}
                  {...(t as TileP)}
                  height={380}
                  bid={bid}
                  ep={`groups.${i}.tiles.${j}`}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

export function CategoryCardsBlock({ p, bid }: BlockComponentProps) {
  const cards: P[] = p.cards ?? [];
  return (
    <Section>
      <SectionHeading eyebrow={p.eyebrow} heading={p.heading} bid={bid} />
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map((c, i) => (
          <Link key={i} href={c.href || '/collections'} className="group block border border-hairline">
            <div
              className="zoom-wrap tile-h relative bg-plate"
              style={{ ['--tile-h']: `${Number(p.height) || 460}px` } as React.CSSProperties}
              {...edImage(bid, `cards.${i}.image`)}
            >
              {c.image ? (
                <Image
                  src={c.image}
                  alt={c.title}
                  fill
                  sizes="(max-width: 900px) 100vw, 50vw"
                  className="zoom-img object-cover"
                />
              ) : (
                <ImagePlaceholder />
              )}
            </div>
            <div className="border-t border-hairline p-8">
              <h3 className="h-display text-[26px]" {...edText(bid, `cards.${i}.title`)}>
                {c.title}
              </h3>
              <p
                className="mt-3 text-[16px] leading-relaxed text-body"
                {...edText(bid, `cards.${i}.body`)}
              >
                {c.body}
              </p>
              <span className="mt-5 inline-block border-b-2 border-brand pb-1 text-[13px] font-semibold uppercase tracking-[.1em]">
                <span {...edText(bid, `cards.${i}.linkLabel`)}>
                  {c.linkLabel || `Explore ${c.title}`}
                </span>{' '}
                →
              </span>
            </div>
          </Link>
        ))}
      </div>
    </Section>
  );
}

export function ProductGridBlock({
  p,
  bid,
  products,
  showPrice = true,
}: BlockComponentProps & { products: CardProduct[]; showPrice?: boolean }) {
  if (!products.length) return null;
  const catalog = p.cardStyle === 'catalog';
  const gridStyle = {
    gridTemplateColumns: `repeat(auto-fit, minmax(${catalog ? 258 : 260}px, 1fr))`,
  };
  const cards = products.map((pr) =>
    catalog ? (
      <ProductCatalogCard key={pr.id} p={pr} showPrice={showPrice} />
    ) : (
      <ProductPlateCard key={pr.id} p={pr} showPrice={showPrice} />
    )
  );
  return (
    <Section background={(p.background as Bg) ?? 'white'}>
      <SectionHeading heading={p.heading} align={p.align ?? 'center'} bid={bid} />
      {p.order === 'random' ? (
        // The query sent a shuffled pool; this shows `limit` of it, chosen
        // afresh on every visit.
        <RandomPick
          id={bid ?? 'grid'}
          count={Math.min(Math.max(Number(p.limit) || 4, 1), 24)}
          className="grid gap-5"
          style={gridStyle}
        >
          {cards}
        </RandomPick>
      ) : (
        <div className="grid gap-5" style={gridStyle}>
          {cards}
        </div>
      )}
      {p.ctaLabel && (
        <div className="mt-12 text-center">
          <CtaLink
            href={p.ctaHref || '/collections'}
            className="btn btn-ink btn-lg"
            bid={bid}
            path="ctaLabel"
          >
            {p.ctaLabel}
          </CtaLink>
        </div>
      )}
    </Section>
  );
}

export function PackagesGridBlock({
  p,
  bid,
  packages,
  showPrice = true,
}: BlockComponentProps & { packages: CardPackage[]; showPrice?: boolean }) {
  if (!packages.length) return null;
  return (
    <Section background={(p.background as Bg) ?? 'surface'} bordered={p.background !== 'ink'}>
      <SectionHeading
        eyebrow={p.eyebrow}
        heading={p.heading}
        body={p.body}
        onDark={p.background === 'ink'}
        bid={bid}
      />
      <div
        className="grid gap-5"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}
      >
        {packages.map((pk) => (
          <PackageCard key={pk.id} pk={pk} showPrice={showPrice} />
        ))}
      </div>
    </Section>
  );
}

export type CollectionCard = {
  id: string;
  handle: string;
  title: string;
  subtitle?: string | null;
  thumbUrl?: string | null;
  count: number;
};

export function CollectionListBlock({
  p,
  bid,
  collections,
}: BlockComponentProps & { collections: CollectionCard[] }) {
  if (!collections.length) return null;
  return (
    <Section background={(p.background as Bg) ?? 'white'}>
      <SectionHeading eyebrow={p.eyebrow} heading={p.heading} bid={bid} />
      <div
        className="grid gap-4"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}
      >
        {collections.map((c) => (
          <Link
            key={c.id}
            href={`/collections/${c.handle}`}
            className="group border border-hairline transition-all duration-200 hover:-translate-y-[3px] hover:border-ink hover:shadow-card-hover"
          >
            <div className="zoom-wrap relative h-[240px] border-b border-hairline bg-plate">
              {c.thumbUrl ? (
                <Image
                  src={c.thumbUrl}
                  alt={c.title}
                  fill
                  sizes="(max-width: 900px) 100vw, 33vw"
                  className="zoom-img object-cover"
                />
              ) : (
                <ImagePlaceholder />
              )}
            </div>
            <div className="p-6">
              <h3 className="font-display text-[19px] font-extrabold uppercase">{c.title}</h3>
              <p className="mt-1.5 text-[13px] text-muted">
                {c.count} {c.count === 1 ? 'product' : 'products'}
                {c.subtitle ? ` · ${c.subtitle}` : ''}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </Section>
  );
}

// -------------------------------------------------------------------- conversion

/**
 * The mark above a step or a feature.
 *
 * Three ways of drawing it, in this order: a picture somebody uploaded for
 * this item, the illustration that belongs to the icon name, and failing both
 * the line glyph it has always used. The middle one is why every card on the
 * site has a drawing without a word of content being re-typed — see
 * lib/illustrations.ts.
 *
 * A drawing is shown whole and on nothing — no yellow chip, no frame — because
 * it arrives with its own colours and its own circle, and boxing it in a
 * brand-coloured square fights both. It is sized in CSS rather than pixels so
 * that it comes down a size on a phone.
 */
function BlockMark({
  icon,
  image,
  alt,
  size,
}: {
  icon?: string;
  image?: string;
  alt?: string;
  size: 'step' | 'feature' | 'large';
}) {
  const drawing = image || illustrationFor(icon);
  const box =
    size === 'large'
      ? 'h-[68px] w-[68px] md:h-[80px] md:w-[80px]'
      : size === 'feature'
        ? 'h-[60px] w-[60px] md:h-[68px] md:w-[68px]'
        : 'h-[56px] w-[56px] md:h-[64px] md:w-[64px]';
  const described = alt ? `${alt} illustration` : '';

  if (drawing) {
    return (
      <span className={cn('flex items-center justify-center', box)}>
        {isVector(drawing) ? (
          // A drawing is the right shape at every size already, and the image
          // optimiser will not serve SVG in any case.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={drawing}
            alt={described}
            width={96}
            height={96}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain"
          />
        ) : (
          <Image
            src={drawing}
            alt={described}
            width={160}
            height={160}
            className="h-full w-full object-contain"
          />
        )}
      </span>
    );
  }

  if (size === 'step') {
    return (
      <span className="flex h-11 w-11 items-center justify-center border border-hairline text-ink">
        <Icon name={icon || 'star'} size={22} />
      </span>
    );
  }

  return (
    <span
      className={cn(
        'mb-4 flex items-center justify-center bg-brand text-ink',
        size === 'large' ? 'h-[56px] w-[56px]' : 'h-[46px] w-[46px]'
      )}
    >
      <Icon name={icon || 'star'} size={size === 'large' ? 26 : 22} />
    </span>
  );
}

export function StepsBlock({ p, bid }: BlockComponentProps) {
  const steps: P[] = p.steps ?? [];
  return (
    <Section background={(p.background as Bg) ?? 'white'} className="md:py-[92px]">
      <SectionHeading eyebrow={p.eyebrow} heading={p.heading} align="center" bid={bid} />
      <div
        className="grid gap-7"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))' }}
      >
        {steps.map((s, i) => (
          <div
            key={i}
            className="rounded-[20px] bg-brand-tint px-6 py-7 text-center md:px-7 md:py-8"
          >
            {/* The drawing leads, with the step number as a badge on it, so a
                reader takes the order from the numbers and the meaning from
                the picture. */}
            <div className="relative mx-auto w-fit">
              <BlockMark icon={s.icon} image={s.image} alt={s.title} size="step" />
              <span className="absolute -right-2 -top-1 flex h-[26px] w-[26px] items-center justify-center rounded-full bg-ink font-display text-[13px] font-black text-white">
                {i + 1}
              </span>
            </div>
            <h3
              className="mt-4 font-display text-[18px] font-extrabold uppercase leading-tight md:text-[19px]"
              {...edText(bid, `steps.${i}.title`)}
            >
              {s.title}
            </h3>
            <p
              className="mt-2.5 text-[15px] leading-relaxed text-body"
              {...edText(bid, `steps.${i}.body`)}
            >
              {s.body}
            </p>
          </div>
        ))}
      </div>
    </Section>
  );
}

export function IconFeaturesBlock({ p, bid }: BlockComponentProps) {
  const items: P[] = p.items ?? [];
  const size = (p.size as string) ?? 'compact';
  const large = size === 'large';
  const standard = size === 'standard' || large;
  const onDark = p.background === 'ink';

  const minWidth = large ? 340 : standard ? 280 : 230;

  return (
    <Section
      background={(p.background as Bg) ?? 'white'}
      className={standard ? undefined : '!py-12'}
    >
      <SectionHeading
        eyebrow={p.eyebrow}
        heading={p.heading}
        body={p.body}
        align={p.align ?? (standard ? 'center' : 'left')}
        onDark={onDark}
        bid={bid}
      />
      <div
        className="grid gap-3.5"
        style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${minWidth}px, 1fr))` }}
      >
        {items.map((f, i) => (
          <div
            key={i}
            className={cn(
              // A soft tint of the brand rather than a hairline box: the
              // drawings carry their own white circle, and a card tinted
              // behind them is what makes that circle read.
              'rounded-[20px] text-center',
              onDark ? 'border border-white/12 bg-white/[.04]' : 'bg-brand-tint',
              large ? 'px-7 py-9 md:px-8' : standard ? 'px-6 py-8 md:px-7' : 'px-5 py-7 md:px-6'
            )}
          >
            <div className="mx-auto w-fit">
              <BlockMark
                icon={f.icon}
                image={f.image}
                alt={f.title}
                size={large ? 'large' : 'feature'}
              />
            </div>
            <h3
              className={cn(
                'mt-4 font-display font-extrabold uppercase leading-tight',
                large ? 'text-[19px] md:text-[20px]' : standard ? 'text-[17px] md:text-[18px]' : 'text-[16px]',
                onDark && 'text-white'
              )}
              {...edText(bid, `items.${i}.title`)}
            >
              {f.title}
            </h3>
            <p
              className={cn(
                'mt-2.5 leading-relaxed',
                large ? 'text-[15px]' : 'text-[14px]',
                onDark ? 'text-ondark-2' : 'text-body'
              )}
              {...edText(bid, `items.${i}.body`)}
            >
              {f.body}
            </p>
          </div>
        ))}
      </div>
    </Section>
  );
}

export function CtaBandBlock({ p, bid }: BlockComponentProps) {
  const primary = p.primary?.[0];
  const secondary = p.secondary?.[0];
  return (
    <section data-reveal-root className="relative overflow-hidden bg-ink">
      <div className="absolute inset-0" {...edImage(bid, 'image')}>
        {p.image ? (
          <Image
            src={p.image}
            alt=""
            fill
            sizes="100vw"
            data-parallax="0.22"
            className="h-full w-full object-cover opacity-[.14]"
            style={{ transform: 'scale(1.14)' }}
          />
        ) : null}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: 'linear-gradient(90deg, #101114 30%, rgba(16,17,20,.55) 100%)',
        }}
      />
      <div className="gutter relative py-[96px] text-center">
        <h2 className="h-section mx-auto max-w-[820px] text-white" {...edText(bid, 'heading')}>
          {p.heading}
        </h2>
        {p.body && (
          <p
            className="mx-auto mt-5 max-w-[620px] text-[18px] leading-relaxed text-ondark-2"
            {...edText(bid, 'body')}
          >
            {p.body}
          </p>
        )}
        <div className="mt-9 flex flex-wrap justify-center gap-3.5">
          {primary?.label && (
            <CtaLink href={primary.href} className="btn btn-yellow btn-lg" bid={bid} path="primary.0.label">
              {primary.label}
            </CtaLink>
          )}
          {secondary?.label && (
            <CtaLink
              href={secondary.href}
              className="btn btn-ghost-light btn-lg"
              bid={bid}
              path="secondary.0.label"
            >
              {secondary.label}
            </CtaLink>
          )}
        </div>
      </div>
    </section>
  );
}

export function QuoteCalloutBlock({ p, bid }: BlockComponentProps) {
  return (
    <Section className="!py-12">
      <div className="flex flex-wrap items-center gap-6 bg-brand px-6 py-5 md:px-8">
        {p.big && (
          <span className="font-display text-[30px] font-black leading-none" {...edText(bid, 'big')}>
            {p.big}
          </span>
        )}
        <div className="flex-1 min-w-[220px]">
          <div
            className="font-display text-[14px] font-extrabold uppercase tracking-[.04em]"
            {...edText(bid, 'heading')}
          >
            {p.heading}
          </div>
          {p.body && (
            <p className="mt-1.5 text-[14px] leading-snug text-brand-on" {...edText(bid, 'body')}>
              {p.body}
            </p>
          )}
        </div>
        <QuoteButton subject={p.subject || 'Custom team kit'} className="btn btn-ink btn-md">
          <span {...edText(bid, 'ctaLabel')}>{p.ctaLabel || 'Request a quote'}</span>
        </QuoteButton>
      </div>
    </Section>
  );
}

// -------------------------------------------------------------------- content

export function RichTextBlock({ p, bid }: BlockComponentProps) {
  const narrow = p.width !== 'full';
  const onDark = p.background === 'ink';
  return (
    <Section background={(p.background as Bg) ?? 'white'}>
      <div
        className={cn(
          narrow && 'mx-auto max-w-[820px]',
          p.align === 'center' && 'text-center'
        )}
      >
        <Eyebrow onDark={onDark} bid={bid} path="eyebrow">
          {p.eyebrow}
        </Eyebrow>
        {p.heading && (
          <h2 className="h-section mb-6" {...edText(bid, 'heading')}>
            {p.heading}
          </h2>
        )}
        <RichText
          text={p.body}
          bid={bid}
          path="body"
          className={cn('text-[17px] leading-[1.65]', onDark ? 'text-ondark-2' : 'text-body')}
        />
      </div>
    </Section>
  );
}

export function ImageTextBlock({ p, bid }: BlockComponentProps) {
  const onDark = p.background === 'ink';
  const cta = p.cta?.[0];
  /*
   * A photograph fills the frame; a product is shown whole.
   *
   * Filling crops whatever does not fit, which is right for a workshop shot
   * and wrong for a thing being sold — the belts arrived square, the frame is
   * twice as wide as it is tall, and cropping to fit took the top off one
   * belt and the bottom off another. "Whole" lets the frame grow taller and
   * never cuts, which costs a little dark space at the sides and no part of
   * the product.
   */
  const whole = p.fit === 'contain';
  const media = (
    <div
      className={cn(
        'zoom-wrap relative',
        // Showing the whole picture leaves space at the sides. That space
        // should be the section's own colour, so the photograph sits on the
        // page rather than on a pale slab in the middle of a dark band.
        whole ? 'min-h-[380px] lg:min-h-[540px]' : 'min-h-[380px] bg-plate'
      )}
      {...edImage(bid, 'image')}
    >
      {p.image ? (
        <Image
          src={p.image}
          alt=""
          fill
          sizes="(max-width: 900px) 100vw, 50vw"
          className={whole ? 'object-contain' : 'object-cover'}
        />
      ) : (
        <ImagePlaceholder />
      )}
    </div>
  );
  const copy = (
    <div className="flex flex-col justify-center">
      <Eyebrow onDark={onDark} bid={bid} path="eyebrow">
        {p.eyebrow}
      </Eyebrow>
      {p.heading && (
        <h2 className="h-section mb-5" {...edText(bid, 'heading')}>
          {p.heading}
        </h2>
      )}
      <RichText
        text={p.body}
        bid={bid}
        path="body"
        className={cn('text-[17px] leading-[1.65]', onDark ? 'text-ondark-2' : 'text-body')}
      />
      {(p.bullets ?? []).length > 0 && (
        <ul className="mt-6 space-y-2.5">
          {(p.bullets as string[]).map((b, i) => (
            <li key={i} className="flex gap-2.5 text-[15px] font-medium">
              <span aria-hidden="true" className="text-success">
                ✓
              </span>
              <span {...edText(bid, `bullets.${i}`)}>{b}</span>
            </li>
          ))}
        </ul>
      )}
      {cta?.label && (
        <div className="mt-8">
          <CtaLink href={cta.href} className="btn btn-ink btn-lg" bid={bid} path="cta.0.label">
            {cta.label}
          </CtaLink>
        </div>
      )}
    </div>
  );

  return (
    <Section background={(p.background as Bg) ?? 'white'}>
      <div className="grid items-stretch gap-10 lg:grid-cols-2">
        {p.side === 'right' ? (
          <>
            {copy}
            {media}
          </>
        ) : (
          <>
            {media}
            {copy}
          </>
        )}
      </div>
    </Section>
  );
}

export function GalleryBlock({ p, bid }: BlockComponentProps) {
  const images: P[] = p.images ?? [];
  if (!images.length) return null;
  return (
    <Section background={(p.background as Bg) ?? 'white'} className="!py-14">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <Eyebrow bid={bid} path="eyebrow">
            {p.eyebrow}
          </Eyebrow>
          {p.heading && (
            <h2
              className="font-display text-[24px] font-extrabold uppercase"
              {...edText(bid, 'heading')}
            >
              {p.heading}
            </h2>
          )}
        </div>
      </div>
      <div
        className="grid gap-3"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}
      >
        {images.map((im, i) => (
          <div
            key={i}
            className="zoom-wrap relative bg-plate"
            style={{ height: Number(p.height) || 260 }}
            {...edImage(bid, `images.${i}.image`)}
          >
            {im.image ? (
              <Image
                src={im.image}
                alt={im.alt || ''}
                fill
                sizes="(max-width: 900px) 50vw, 25vw"
                className="zoom-img object-cover"
              />
            ) : (
              <ImagePlaceholder />
            )}
          </div>
        ))}
      </div>
    </Section>
  );
}

export function TeamGridBlock({ p, bid }: BlockComponentProps) {
  const people: P[] = p.people ?? [];
  if (!people.length) return null;
  return (
    <Section background={(p.background as Bg) ?? 'white'}>
      <SectionHeading eyebrow={p.eyebrow} heading={p.heading} bid={bid} />
      <div
        className="grid gap-5"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}
      >
        {people.map((m, i) => (
          <div key={i} className="border border-hairline">
            <div className="zoom-wrap relative h-[300px] bg-plate" {...edImage(bid, `people.${i}.image`)}>
              {m.image ? (
                <Image
                  src={m.image}
                  alt={m.name}
                  fill
                  sizes="(max-width: 900px) 50vw, 25vw"
                  className="zoom-img object-cover"
                />
              ) : (
                <ImagePlaceholder label="Portrait" />
              )}
            </div>
            <div className="p-6">
              <h3
                className="font-display text-[17px] font-extrabold uppercase"
                {...edText(bid, `people.${i}.name`)}
              >
                {m.name}
              </h3>
              <p
                className="mt-1 text-[13px] font-semibold uppercase tracking-[.1em] text-brand-text"
                {...edText(bid, `people.${i}.role`)}
              >
                {m.role}
              </p>
              {m.bio && (
                <p
                  className="mt-3 text-[14px] leading-relaxed text-body"
                  {...edText(bid, `people.${i}.bio`)}
                >
                  {m.bio}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

export function TimelineBlock({ p, bid }: BlockComponentProps) {
  const items: P[] = p.items ?? [];
  if (!items.length) return null;
  return (
    <Section background={(p.background as Bg) ?? 'surface'}>
      <SectionHeading eyebrow={p.eyebrow} heading={p.heading} bid={bid} />
      <ol className="border-t-2 border-ink">
        {items.map((it, i) => (
          <li
            key={i}
            className="grid gap-4 border-b border-hairline-2 bg-white px-6 py-7 md:grid-cols-[160px_1fr]"
          >
            <span
              className="font-display text-[28px] font-black leading-none"
              {...edText(bid, `items.${i}.year`)}
            >
              {it.year}
            </span>
            <div>
              <h3
                className="font-display text-[17px] font-extrabold uppercase"
                {...edText(bid, `items.${i}.title`)}
              >
                {it.title}
              </h3>
              <p
                className="mt-2 max-w-[760px] text-[15px] leading-relaxed text-body"
                {...edText(bid, `items.${i}.body`)}
              >
                {it.body}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

export function MapEmbedBlock({ p, bid }: BlockComponentProps) {
  if (!p.src) return null;
  return (
    <Section background={(p.background as Bg) ?? 'white'} className="!py-14">
      {p.heading && (
        <h2 className="h-section mb-7" {...edText(bid, 'heading')}>
          {p.heading}
        </h2>
      )}
      <div className="border border-hairline">
        <iframe
          src={p.src}
          title={p.heading || 'Map'}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="w-full"
          style={{ height: Number(p.height) || 420, border: 0 }}
        />
      </div>
    </Section>
  );
}

export function SpacerBlock({ p }: BlockComponentProps) {
  return (
    <div className={BG_CLASS[(p.background as Bg) ?? 'white']}>
      <div className="gutter" style={{ paddingTop: Number(p.height) || 0 }}>
        {p.rule && <hr className="border-0 border-t border-hairline" />}
      </div>
      <div style={{ height: Number(p.height) || 0 }} />
    </div>
  );
}

export function HtmlBlock({ p }: BlockComponentProps) {
  return (
    <Section background={(p.background as Bg) ?? 'white'} className="!py-10">
      <div dangerouslySetInnerHTML={{ __html: String(p.html ?? '') }} />
    </Section>
  );
}

// -------------------------------------------------------------------- helpers

/** Renders as a quote-opening button for "#quote", otherwise a link. */
export function CtaLink({
  href,
  className,
  children,
  bid,
  path,
}: {
  href?: string;
  className?: string;
  children: React.ReactNode;
  bid?: string;
  path?: string;
}) {
  const label = path ? <span {...edText(bid, path)}>{children}</span> : children;

  if (!href || href === '#quote') {
    return (
      <QuoteButton className={className} subject="Custom team kit">
        {label}
      </QuoteButton>
    );
  }
  if (/^(https?:|mailto:|tel:)/.test(href)) {
    return (
      <a href={href} className={className}>
        {label}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {label}
    </Link>
  );
}

/** Google's four-colour G, for the reviews band. */
function GoogleG({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.8-2.1 5.1-4.4 6.700v5.5h7.1c4.2-3.8 6.6-9.5 6.6-16.2z"
      />
      <path
        fill="#34A853"
        d="M24 46c6 0 11-2 14.6-5.3l-7.1-5.5c-2 1.3-4.5 2.1-7.5 2.1-5.8 0-10.7-3.9-12.5-9.1H4.2v5.7C7.8 41.1 15.3 46 24 46z"
      />
      <path fill="#FBBC05" d="M11.5 28.2c-.5-1.3-.7-2.7-.7-4.2s.3-2.9.7-4.2V14H4.2A22 22 0 0 0 2 24c0 3.6.9 6.9 2.2 10l7.3-5.8z" />
      <path
        fill="#EA4335"
        d="M24 10.7c3.3 0 6.2 1.1 8.5 3.3l6.3-6.3C35 4.1 30 2 24 2 15.3 2 7.8 6.9 4.2 14l7.3 5.8c1.8-5.2 6.7-9.1 12.5-9.1z"
      />
    </svg>
  );
}

function Stars({ rating, size = 15 }: { rating: number; size?: number }) {
  const whole = Math.max(0, Math.min(5, Math.round(rating || 0)));
  return (
    <span className="tracking-[1px] text-gold" style={{ fontSize: size }} aria-hidden="true">
      {'★'.repeat(whole)}
      <span className="text-[#D6D6D1]">{'★'.repeat(5 - whole)}</span>
    </span>
  );
}

/**
 * The Google listing: the score, and whatever reviews are worth quoting.
 *
 * The numbers are typed in rather than fetched. Google charges for the API
 * that serves them and the free share link cannot be read by a server, so a
 * field the shop can update in a minute beats a feed that silently empties.
 */
export function GoogleReviewsBlock({
  p,
  bid,
  live,
}: BlockComponentProps & {
  /** Straight from the Google listing, when the API key is set up. */
  live?: {
    rating: number;
    total: number;
    url: string | null;
    reviews: { author: string; rating: number; when: string; text: string; url: string | null }[];
  } | null;
}) {
  // Google's own figures win over anything typed in, so the page cannot drift
  // out of date; the typed ones stay as the fallback until the key is set up.
  const items: P[] = live?.reviews?.length ? live.reviews : (p.items ?? []).filter((r: P) => r?.text);
  const rating = live?.rating || Number(p.rating) || 0;
  const count = live?.total ? live.total.toLocaleString('en-US') : String(p.reviewCount ?? '').trim();
  const url = String(p.profileUrl ?? '').trim() || live?.url || '';
  const writeUrl = String(p.writeUrl ?? '').trim();
  const onDark = p.background === 'ink';

  return (
    <Section background={(p.background as Bg) ?? 'surface'}>
      <SectionHeading
        eyebrow={p.eyebrow}
        heading={p.heading}
        body={p.body}
        align="center"
        onDark={onDark}
        bid={bid}
        className="mb-8"
      />

      <div
        className={cn(
          'mx-auto flex max-w-[620px] flex-col items-center gap-4 border px-6 py-7 text-center',
          onDark ? 'border-white/15 bg-white/5' : 'border-hairline bg-white'
        )}
      >
        <span className="flex items-center gap-2.5">
          <GoogleG size={24} />
          <span className="text-[15px] font-bold uppercase tracking-[.1em]">Google reviews</span>
        </span>

        {rating > 0 && (
          <span className="flex flex-wrap items-center justify-center gap-3">
            <span
              className="font-display text-[44px] font-black leading-none"
              {...(live ? {} : edText(bid, 'rating'))}
            >
              {live ? live.rating.toFixed(1) : p.rating}
            </span>
            <span className="flex flex-col items-start">
              <Stars rating={rating} size={18} />
              {count && (
                <span
                  className={cn('text-[13px]', onDark ? 'text-ondark-2' : 'text-muted')}
                  {...(live ? {} : edText(bid, 'reviewCount'))}
                >
                  from {count} reviews
                </span>
              )}
            </span>
          </span>
        )}

        <span className="flex flex-wrap items-center justify-center gap-2.5">
          {url && (
            <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-outline px-5 py-3 text-[13px]">
              Read our Google reviews
            </a>
          )}
          {writeUrl && (
            <a href={writeUrl} target="_blank" rel="noopener noreferrer" className="btn btn-yellow px-5 py-3 text-[13px]">
              Write a review
            </a>
          )}
        </span>
      </div>

      {items.length > 0 && (
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.slice(0, Math.max(1, Number(p.limit) || 6)).map((r, i) => (
            <article
              key={i}
              className={cn(
                'flex flex-col border px-6 py-6',
                onDark ? 'border-white/15 bg-white/5' : 'border-hairline bg-white shadow-review'
              )}
            >
              <span className="flex items-center justify-between">
                <Stars rating={Number(r.rating) || 5} />
                <GoogleG size={16} />
              </span>
              <p
                className={cn('mt-3 text-[15px] leading-[1.65]', onDark ? 'text-ondark-2' : 'text-quote')}
                {...(live ? {} : edText(bid, `items.${i}.text`))}
              >
                {r.text}
              </p>
              <span className="mt-5 flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-brand">
                  {String(r.author ?? '?')
                    .split(' ')
                    .map((w: string) => w[0])
                    .filter(Boolean)
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()}
                </span>
                <span>
                  <span className="block text-[14px] font-bold" {...(live ? {} : edText(bid, `items.${i}.author`))}>
                    {r.author}
                  </span>
                  {r.when && (
                    <span
                      className={cn('block text-[12px]', onDark ? 'text-ondark-2' : 'text-muted')}
                      {...(live ? {} : edText(bid, `items.${i}.when`))}
                    >
                      {r.when}
                    </span>
                  )}
                </span>
              </span>
            </article>
          ))}
        </div>
      )}

      {live && (
        // Google asks that reviews taken from its listing say where they came from.
        <p className={cn('mt-5 text-center text-[12px]', onDark ? 'text-ondark-2' : 'text-muted')}>
          Reviews from Google, refreshed automatically.
        </p>
      )}
    </Section>
  );
}
