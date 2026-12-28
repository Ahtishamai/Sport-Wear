import { getSettings } from '@/lib/settings';
import { getNav, getNavCollections } from '@/lib/queries';
import { QuoteProvider } from '@/components/site/QuoteProvider';
import { ShopCartProvider } from '@/components/shop/CartProvider';
import { AnnouncementBar, Header } from '@/components/site/Header';
import { Footer } from '@/components/site/Footer';
import { ScrollProgress, SiteEffects } from '@/components/site/SiteEffects';
import { NewYearTheme } from '@/components/site/NewYearTheme';
import { EditBar } from '@/components/site/EditBar';
import { Beacon } from '@/components/site/Beacon';
import { JsonLd } from '@/components/site/JsonLd';
import { businessLd, websiteLd } from '@/lib/schema';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [settings, nav, collections] = await Promise.all([
    getSettings(),
    getNav(),
    getNavCollections(),
  ]);

  /*
   * Whether the site is wearing the New Year dressing right now.
   *
   * The end date is read here rather than in the browser: the ribbon is the
   * first thing on the page, and deciding on the client would mean sending
   * a countdown and then taking it away again.
   *
   * This is the answer for everyone. The component can still dress a single
   * visit on top of it, which is how the theme is previewed on the live site
   * before it is switched on for all of it - see NewYearTheme.
   */
  const newYear =
    settings.newYearTheme && new Date() < new Date(`${settings.newYearThemeEnds}T23:59:59`);

  return (
    // The cart follows the shopper around the catalogue, so it lives here.
    <ShopCartProvider>
    <QuoteProvider
      settings={{
        quoteHeadline: settings.quoteHeadline,
        quoteEyebrow: settings.quoteEyebrow,
        quoteReassurance: settings.quoteReassurance,
        quoteSuccessTitle: settings.quoteSuccessTitle,
        quoteSuccessBody: settings.quoteSuccessBody,
        deadlineOptions: settings.deadlineOptions,
        sportOptions: settings.sportOptions,
      }}
    >
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <ScrollProgress />
      <SiteEffects />
      <NewYearTheme
        enabled={newYear}
        target={settings.newYearThemeTarget}
        message={settings.newYearThemeMessage}
      />

      {settings.announcementEnabled && <AnnouncementBar items={settings.announcement} />}
      <Header
        nav={nav.header}
        collections={collections}
        logo={settings.logoDark}
        phone={settings.phone}
        phoneHref={settings.phoneHref}
        siteName={settings.siteName}
      />
      <main id="main">{children}</main>
      <Footer settings={settings} shop={nav.footerShop} company={nav.footerCompany} />
      <EditBar />
      {/* Counts the view. Never runs in the admin, which is a layout of its own. */}
      <Beacon />

      {/* One business and one site, declared once; see lib/schema.ts. */}
      <JsonLd data={businessLd(settings)} />
      <JsonLd data={websiteLd(settings.siteName)} />
    </QuoteProvider>
    </ShopCartProvider>
  );
}
