import Link from 'next/link';
import { prisma, plain } from '@/lib/db';
import { AdminPage, Badge, LinkButton, Table, Td, Th } from '@/components/admin/ui';

export const dynamic = 'force-dynamic';

export default async function CollectionsIndex() {
  const collections = await prisma.collection.findMany({
    orderBy: { position: 'asc' },
    // Named rather than "everything", so a column added to the table later
    // cannot take this list down before somebody has run the migration.
    select: {
      id: true,
      handle: true,
      title: true,
      status: true,
      position: true,
      showInNav: true,
      subtitle: true,
      thumbUrl: true,
      _count: { select: { products: true } },
      parentLinks: { orderBy: { position: 'asc' }, select: { parentId: true } },
    },
  });

  // Listed as a tree: every primary collection, each followed by the
  // sub-collections filed under it, so the table reads like the menu does.
  // One filed under two parents is listed under both, as it is on the site.
  const rows = plain(collections).map((c) => ({
    ...c,
    parentIds: c.parentLinks.map((l: { parentId: string }) => l.parentId),
  }));
  const ordered = rows
    .filter((c) => c.parentIds.length === 0)
    .flatMap((parent) => [
      { ...parent, depth: 0, under: '' },
      ...rows
        .filter((c) => c.parentIds.includes(parent.id))
        .map((c) => ({ ...c, depth: 1, under: parent.id })),
    ]);
  // A sub-collection whose parent is a draft, or otherwise unreachable above,
  // would drop off the list entirely — keep it at the end rather than lose it.
  const shown = [
    ...ordered,
    ...rows
      .filter((c) => !ordered.some((o) => o.id === c.id))
      .map((c) => ({ ...c, depth: 0, under: '' })),
  ];
  const titleOf = (id: string) => rows.find((r) => r.id === id)?.title ?? '—';

  return (
    <AdminPage
      title="Collections"
      description="Each collection is its own catalog page with filters, SEO fields and optional extra sections."
      actions={
        <LinkButton href="/admin/collections/new" variant="ink">
          New collection
        </LinkButton>
      }
    >
      <Table>
        <thead>
          <tr>
            <Th>Collection</Th>
            <Th>Sits under</Th>
            <Th>URL</Th>
            <Th>Products</Th>
            <Th>Status</Th>
            <Th>Position</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {shown.map((c) => (
            <tr key={c.under ? `${c.under}-${c.id}` : c.id}>
              <Td>
                <span style={c.depth ? { paddingLeft: 18 } : undefined} className="block">
                  {c.depth > 0 && <span className="mr-1.5 text-[#B5B7BC]">└</span>}
                  <Link
                    href={`/admin/collections/${c.handle}`}
                    className="font-semibold hover:underline"
                  >
                    {c.title}
                  </Link>
                  {c.subtitle && (
                    <span className="block text-[12px] text-[#8A8C93]">{c.subtitle}</span>
                  )}
                </span>
              </Td>
              <Td className="text-[13px] text-[#6B6D74]">
                {c.parentIds.length === 0
                  ? 'Primary collection'
                  : c.parentIds.map(titleOf).join(' · ')}
              </Td>
              <Td className="text-[13px] text-[#6B6D74]">/collections/{c.handle}</Td>
              <Td className="text-[13px]">{c._count.products}</Td>
              <Td>
                <Badge tone={c.status === 'PUBLISHED' ? 'green' : 'neutral'}>{c.status}</Badge>
              </Td>
              <Td className="text-[13px]">{c.position}</Td>
              <Td className="text-right">
                <Link
                  href={`/collections/${c.handle}`}
                  target="_blank"
                  className="text-[12px] font-semibold text-[#8A8C93] hover:text-ink"
                >
                  View
                </Link>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </AdminPage>
  );
}
