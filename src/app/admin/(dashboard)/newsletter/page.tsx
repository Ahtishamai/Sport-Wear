import { plain, prisma } from '@/lib/db';
import { tablesReady } from '@/lib/newsletter-db';
import { NewsletterHome } from '@/components/admin/NewsletterHome';

export const dynamic = 'force-dynamic';

export default async function NewsletterPage() {
  const ready = await tablesReady();
  if (!ready) {
    return (
      <NewsletterHome
        ready={false}
        counts={{ subscribed: 0, unsubscribed: 0, bounced: 0, suppressed: 0 }}
        campaigns={[]}
      />
    );
  }

  const [subscribed, unsubscribed, bounced, suppressed, rows] = await Promise.all([
    prisma.subscriber.count({ where: { status: 'SUBSCRIBED' } }),
    prisma.subscriber.count({ where: { status: 'UNSUBSCRIBED' } }),
    prisma.subscriber.count({ where: { status: 'BOUNCED' } }),
    prisma.suppression.count(),
    prisma.campaign.findMany({
      orderBy: { createdAt: 'desc' },
      take: 40,
      select: { id: true, name: true, subject: true, status: true, createdAt: true },
    }),
  ]);

  // One grouped read rather than a pair of counts per campaign, because this
  // shop is allowed two database connections at once.
  const sends = await prisma.campaignSend.groupBy({
    by: ['campaignId'],
    where: { campaignId: { in: rows.map((r) => r.id) }, status: 'SENT' },
    _count: { _all: true },
  });
  const opens = await prisma.campaignSend.groupBy({
    by: ['campaignId'],
    where: { campaignId: { in: rows.map((r) => r.id) }, openedAt: { not: null } },
    _count: { _all: true },
  });

  const sentBy = new Map(sends.map((s) => [s.campaignId, s._count._all]));
  const openBy = new Map(opens.map((s) => [s.campaignId, s._count._all]));

  return (
    <NewsletterHome
      ready
      counts={{ subscribed, unsubscribed, bounced, suppressed }}
      campaigns={plain(rows).map((c) => {
        const sent = sentBy.get(c.id) ?? 0;
        const opened = openBy.get(c.id) ?? 0;
        return {
          ...c,
          createdAt: String(c.createdAt),
          sentCount: sent,
          openRate: sent ? Math.round((opened / sent) * 1000) / 10 : 0,
        };
      })}
    />
  );
}
