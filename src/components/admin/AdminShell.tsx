'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { SessionUser } from '@/lib/auth';
import { Icon } from '@/components/site/Icon';
import type { AreaKey } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { ConfirmProvider, ToastProvider } from './ui';

const NAV: {
  group: string;
  items: { label: string; href: string; icon: string; area?: AreaKey }[];
}[] = [
  {
    group: 'Overview',
    items: [
      { label: 'Dashboard', href: '/admin', icon: 'star' },
      { label: 'Traffic', href: '/admin/traffic', icon: 'chart' },
    ],
  },
  {
    group: 'Leads',
    items: [
      { label: 'Quote requests', href: '/admin/quotes', icon: 'tag', area: 'orders' },
      { label: 'Contact messages', href: '/admin/contacts', icon: 'mail', area: 'orders' },
      { label: 'Customers', href: '/admin/customers', icon: 'users', area: 'orders' },
    ],
  },
  {
    group: 'Catalog',
    items: [
      { label: 'Products', href: '/admin/products', icon: 'shield', area: 'catalog' },
      { label: 'Collections', href: '/admin/collections', icon: 'palette', area: 'catalog' },
      { label: 'Team packages', href: '/admin/packages', icon: 'truck', area: 'catalog' },
      { label: 'Discount codes', href: '/admin/discounts', icon: 'tag', area: 'catalog' },
    ],
  },
  {
    group: 'Team stores',
    items: [
      { label: 'Stores', href: '/admin/stores', icon: 'shield', area: 'stores' },
      { label: 'Shop orders', href: '/admin/shop-orders', icon: 'tag', area: 'orders' },
      { label: 'Store orders', href: '/admin/store-orders', icon: 'truck', area: 'orders' },
      { label: 'Invoice payments', href: '/admin/payments', icon: 'check', area: 'orders' },
    ],
  },
  {
    group: 'Newsletter',
    items: [
      { label: 'Campaigns', href: '/admin/newsletter', icon: 'mail', area: 'newsletter' },
      { label: 'Mailing list', href: '/admin/subscribers', icon: 'users', area: 'newsletter' },
    ],
  },
  {
    group: 'Content',
    items: [
      { label: 'Pages', href: '/admin/pages', icon: 'chat', area: 'content' },
      { label: 'Reviews', href: '/admin/reviews', icon: 'star', area: 'content' },
      { label: 'FAQs', href: '/admin/faqs', icon: 'clock', area: 'content' },
      { label: 'Media', href: '/admin/media', icon: 'art', area: 'content' },
    ],
  },
  {
    group: 'Settings',
    items: [
      { label: 'Navigation', href: '/admin/navigation', icon: 'ruler', area: 'settings' },
      { label: 'Dead ends', href: '/admin/not-found', icon: 'close', area: 'settings' },
      { label: 'Redirects', href: '/admin/redirects', icon: 'truck', area: 'settings' },
      { label: 'Site settings', href: '/admin/settings', icon: 'factory', area: 'settings' },
      { label: 'Users', href: '/admin/users', icon: 'check', area: 'users' },
      // No area: everyone sees Trash, filtered to what they can manage.
      { label: 'Trash', href: '/admin/trash', icon: 'close' },
    ],
  },
];

export function AdminShell({
  user,
  areas,
  children,
}: {
  user: SessionUser;
  areas: AreaKey[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // Only show what this account can actually open. Groups left with nothing
  // in them disappear rather than sitting there as empty headings.
  const visibleNav = NAV.map((g) => ({
    ...g,
    items: g.items.filter((it) => !it.area || areas.includes(it.area)),
  })).filter((g) => g.items.length > 0);

  const isActive = (href: string) =>
    href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);

  /*
   * The page being looked at, for the bar on a phone.
   *
   * The longest matching address wins, so /admin/quotes/abc is the quote
   * requests page rather than the dashboard, which /admin would also match.
   */
  const here = visibleNav
    .flatMap((g) => g.items.map((it) => ({ ...it, group: g.group })))
    .filter((it) => isActive(it.href))
    .sort((a, b) => b.href.length - a.href.length)[0];

  // A drawer that is open should close on Escape, and the page behind it
  // should not scroll away underneath it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/admin/login');
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-[#F4F4F2]">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[272px] shrink-0 flex-col bg-ink text-white transition-transform lg:static lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-[18px]">
          <Link href="/admin" className="font-display text-[17px] font-black uppercase tracking-[.08em]">
            Design<span className="text-brand">SW</span>
          </Link>
          <button
            type="button"
            className="p-1 lg:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {visibleNav.map((g, i) => (
            /*
              A rule between the groups. Six headings in the same colour at
              the same size down one column read as one long list with words
              in it; a line is what makes them separate things.
            */
            <div
              key={g.group}
              className={cn(
                'pb-4',
                i > 0 && 'mt-4 border-t border-white/10 pt-4'
              )}
            >
              <div className="px-3 pb-2 text-[11px] font-bold uppercase tracking-[.16em] text-white/45">
                {g.group}
              </div>
              <ul className="space-y-0.5">
                {g.items.map((it) => (
                  <li key={it.href}>
                    <Link
                      href={it.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        'flex items-center gap-2.5 rounded px-3 py-[9px] text-[15px] font-medium transition-colors',
                        isActive(it.href)
                          ? 'bg-brand text-ink'
                          : 'text-white/70 hover:bg-white/10 hover:text-white'
                      )}
                    >
                      <Icon name={it.icon} size={18} />
                      {it.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 p-4">
          <Link
            href="/"
            target="_blank"
            className="mb-3 flex items-center gap-2 text-[14px] font-medium text-white/70 hover:text-brand"
          >
            <Icon name="arrowRight" size={16} />
            View the site
          </Link>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-[12px] font-bold text-ink">
              {user.name.slice(0, 2).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{user.name}</span>
              <span className="block truncate text-[12px] text-white/60">{user.role}</span>
            </span>
          </div>
          {/*
            Logging out used to be a small × beside the name, which is the
            same mark that closes the menu two inches above it and reads as
            "remove this person" rather than "sign out". It says what it does.
          */}
          <button
            type="button"
            onClick={logout}
            className="mt-3 w-full rounded border border-white/15 px-3 py-2 text-[13px] font-semibold text-white/75 transition-colors hover:border-white/35 hover:bg-white/10 hover:text-white"
          >
            Log out
          </button>
        </div>
      </aside>

      {open && (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/*
          The bar on a phone said "Admin", which is the one thing somebody
          looking at it already knows. It says where they are instead, with
          the section above the page so the answer is not just "Products"
          with no idea what that sits under.
        */}
        <div className="sticky top-0 z-30 flex items-center gap-3 border-b border-[#E3E3DF] bg-white px-4 py-2.5 lg:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            aria-expanded={open}
            className="-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded hover:bg-[#F4F4F2]"
          >
            <Icon name="menu" size={22} />
          </button>
          <span className="min-w-0 flex-1 leading-tight">
            {here ? (
              <>
                <span className="block truncate text-[11px] font-semibold uppercase tracking-[.12em] text-[#6B6D74]">
                  {here.group}
                </span>
                <span className="block truncate font-display text-[16px] font-black">
                  {here.label}
                </span>
              </>
            ) : (
              <span className="block font-display text-[16px] font-black uppercase">Admin</span>
            )}
          </span>
          <Link
            href="/"
            target="_blank"
            aria-label="View the site"
            title="View the site"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded text-[#6B6D74] hover:bg-[#F4F4F2] hover:text-ink"
          >
            <Icon name="arrowRight" size={18} />
          </Link>
        </div>
        <div className="min-w-0 flex-1">
          <ToastProvider>
            <ConfirmProvider>{children}</ConfirmProvider>
          </ToastProvider>
        </div>
      </div>
    </div>
  );
}
