import 'server-only';
import { prisma } from './db';
import { audienceWhere, makeToken, type AudienceFilter } from './newsletter';
import type { EmailBlock } from './newsletter-render';
import { renderFor, sendOne } from './newsletter-db';

/**
 * Sending a campaign, a few at a time.
 *
 * This shop is on shared hosting: one mail server with an hourly ceiling, a
 * database that allows two connections at once, and no worker process to put
 * a queue behind. So the send is not a loop that runs to the end — it is a
 * list of rows that something nudges repeatedly until they are all done.
 *
 * That shape is worth the awkwardness. A send that stops halfway, because
 * the request timed out or the host restarted the app, can be picked up
 * again without writing to anybody twice, because what has been sent is in
 * the table rather than in a variable.
 */

/** How many go out in one nudge, and how long to wait between each. */
export const BATCH = 10;
export const GAP_MS = 1200;

export type BatchResult = {
  sent: number;
  failed: number;
  remaining: number;
  done: boolean;
  status: string;
};

/**
 * Writes one row per recipient, before anything is sent.
 *
 * Done in one go, up front, so the list cannot change under a send that is
 * already running: somebody who unsubscribes midway through is already in
 * the table, and is skipped when their turn comes rather than vanishing and
 * shifting everybody else along.
 */
export async function buildQueue(campaignId: string, audience: AudienceFilter | null) {
  const subscribers = await prisma.subscriber.findMany({
    where: audienceWhere(audience),
    select: { id: true, email: true },
  });

  const existing = new Set(
    (
      await prisma.campaignSend.findMany({
        where: { campaignId },
        select: { subscriberId: true },
      })
    ).map((s) => s.subscriberId)
  );

  const fresh = subscribers.filter((s) => !existing.has(s.id));
  if (fresh.length) {
    await prisma.campaignSend.createMany({
      data: fresh.map((s) => ({
        campaignId,
        subscriberId: s.id,
        email: s.email,
        token: makeToken(),
        status: 'QUEUED' as const,
      })),
      skipDuplicates: true,
    });
  }

  return subscribers.length;
}

/**
 * Sends the next few, and says what is left.
 *
 * Every address is checked against the suppression list at the moment of
 * sending, not at the moment of queueing. Somebody who unsubscribed while
 * the campaign was going out is the person most likely to complain about
 * receiving it, and the gap between those two moments is exactly where that
 * happens.
 */
export async function sendBatch(campaignId: string): Promise<BatchResult> {
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) return { sent: 0, failed: 0, remaining: 0, done: true, status: 'MISSING' };
  if (campaign.status !== 'SENDING') {
    return { sent: 0, failed: 0, remaining: 0, done: true, status: campaign.status };
  }

  const queued = await prisma.campaignSend.findMany({
    where: { campaignId, status: 'QUEUED' },
    take: BATCH,
    include: { subscriber: { select: { token: true, status: true } } },
  });

  if (queued.length === 0) {
    await prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'SENT', finishedAt: new Date() },
    });
    return { sent: 0, failed: 0, remaining: 0, done: true, status: 'SENT' };
  }

  const suppressed = new Set(
    (
      await prisma.suppression.findMany({
        where: { email: { in: queued.map((q) => q.email) } },
        select: { email: true },
      })
    ).map((s) => s.email)
  );

  const blocks = (Array.isArray(campaign.blocks) ? campaign.blocks : []) as unknown as EmailBlock[];
  let sent = 0;
  let failed = 0;

  for (const job of queued) {
    // Said no since the queue was built, or said no long ago and arrived
    // here by some other route. Either way, not sent to.
    if (suppressed.has(job.email) || job.subscriber.status !== 'SUBSCRIBED') {
      await prisma.campaignSend.update({
        where: { id: job.id },
        data: { status: 'SKIPPED', error: 'Unsubscribed before this was sent' },
      });
      continue;
    }

    try {
      const { html, text, unsubscribeUrl } = await renderFor(blocks, campaign.preheader, {
        unsubscribeToken: job.subscriber.token,
        sendToken: job.token,
      });

      const res = await sendOne({
        to: job.email,
        subject: campaign.subject,
        html,
        text,
        unsubscribeUrl,
        replyTo: campaign.replyTo || undefined,
      });

      if (res.ok) {
        await prisma.campaignSend.update({
          where: { id: job.id },
          data: { status: 'SENT', sentAt: new Date() },
        });
        await prisma.subscriber.update({
          where: { id: job.subscriberId },
          data: { lastSentAt: new Date() },
        });
        sent++;
      } else {
        await prisma.campaignSend.update({
          where: { id: job.id },
          data: { status: 'FAILED', error: String(res.error ?? '').slice(0, 255) },
        });
        failed++;
      }
    } catch (err) {
      await prisma.campaignSend.update({
        where: { id: job.id },
        data: {
          status: 'FAILED',
          error: (err instanceof Error ? err.message : String(err)).slice(0, 255),
        },
      });
      failed++;
    }

    // A pause between messages, because a shared mail server treats a burst
    // as something to throttle and a steady trickle as something to deliver.
    if (GAP_MS > 0) await new Promise((r) => setTimeout(r, GAP_MS));
  }

  const remaining = await prisma.campaignSend.count({ where: { campaignId, status: 'QUEUED' } });
  if (remaining === 0) {
    await prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'SENT', finishedAt: new Date() },
    });
  }

  return { sent, failed, remaining, done: remaining === 0, status: remaining === 0 ? 'SENT' : 'SENDING' };
}

/** What a campaign has done so far, for the screen that reports it. */
export async function campaignStats(campaignId: string) {
  const rows = await prisma.campaignSend.groupBy({
    by: ['status'],
    where: { campaignId },
    _count: { _all: true },
  });

  const by = (s: string) => rows.find((r) => r.status === s)?._count._all ?? 0;
  const sent = by('SENT');

  const [opened, clicked] = await Promise.all([
    prisma.campaignSend.count({ where: { campaignId, openedAt: { not: null } } }),
    prisma.campaignSend.count({ where: { campaignId, clickedAt: { not: null } } }),
  ]);

  const unsubscribed = await prisma.campaignSend.count({
    where: { campaignId, subscriber: { status: 'UNSUBSCRIBED' } },
  });

  const share = (n: number) => (sent > 0 ? Math.round((n / sent) * 1000) / 10 : 0);

  return {
    queued: by('QUEUED'),
    sent,
    failed: by('FAILED'),
    bounced: by('BOUNCED'),
    skipped: by('SKIPPED'),
    opened,
    clicked,
    unsubscribed,
    openRate: share(opened),
    clickRate: share(clicked),
    total: rows.reduce((a, r) => a + r._count._all, 0),
  };
}
