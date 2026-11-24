import { getAccessor } from '@/lib/auth';
import { badRequest, forbidden, json, serverError, unauthorized } from '@/lib/api';
import { canUseResource } from '@/lib/permissions';
import { prisma } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { campaignProblem, contentWarnings, audienceWhere, type AudienceFilter } from '@/lib/newsletter';
import { renderEmail, type EmailBlock } from '@/lib/newsletter-render';
import { brandBits, importContacts, renderFor, sendOne, tablesReady } from '@/lib/newsletter-db';
import { buildQueue, campaignStats, sendBatch } from '@/lib/newsletter-send';

/**
 * Everything the newsletter screens ask the server to do.
 *
 * One endpoint with an action, rather than six, because they share the same
 * guard and the same refusal to do anything before the tables exist. Sending
 * is the only action that writes to a customer, and it is the only one that
 * checks twice.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  const user = await getAccessor();
  if (!user) return unauthorized();
  if (!canUseResource(user, 'campaigns')) return forbidden();

  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? '');

  if (!(await tablesReady())) {
    return json(
      { error: 'The newsletter tables are not there yet. Run scripts/sql/add-newsletter.sql once.' },
      503
    );
  }

  try {
    switch (action) {
      case 'import':
        return json(await importContacts());

      case 'preview': {
        const { html } = await buildPreview(body);
        return json({ html });
      }

      case 'check': {
        const { html, settings } = await buildPreview(body);
        return json({
          warnings: contentWarnings({
            subject: String(body?.subject ?? ''),
            html,
            hasUnsubscribe: html.includes('/unsubscribe/'),
            hasAddress: Boolean(settings.address && html.includes(settings.address)),
          }),
        });
      }

      case 'test': {
        const to = String(body?.to ?? '').trim();
        if (!to.includes('@')) return badRequest('Where should the test go?');

        const blocks = blocksOf(body);
        const { html, text, unsubscribeUrl } = await renderFor(blocks, String(body?.preheader ?? ''));
        const res = await sendOne({
          to,
          subject: '[TEST] ' + String(body?.subject ?? 'Newsletter'),
          html,
          text,
          unsubscribeUrl,
        });
        return res.ok ? json({ ok: true }) : json({ error: res.error ?? 'It would not send.' }, 502);
      }

      case 'audience': {
        const audience = (body?.audience ?? null) as AudienceFilter | null;
        return json({ recipients: await prisma.subscriber.count({ where: audienceWhere(audience) }) });
      }

      /*
       * Starts a send.
       *
       * The HTML is frozen here, not read at delivery, so editing a campaign
       * after it has started cannot change what somebody is about to be
       * sent. The queue is written before the status changes, so a send that
       * is interrupted has a list to come back to.
       */
      case 'start': {
        const id = String(body?.id ?? '');
        const campaign = await prisma.campaign.findUnique({ where: { id } });
        if (!campaign) return badRequest('No such campaign.');

        const audience = (campaign.audience ?? null) as AudienceFilter | null;
        const recipients = await prisma.subscriber.count({ where: audienceWhere(audience) });
        const blocks = (Array.isArray(campaign.blocks) ? campaign.blocks : []) as unknown as EmailBlock[];
        const { html } = await renderFor(blocks, campaign.preheader);

        const problem = campaignProblem({
          subject: campaign.subject,
          html,
          fromEmail: campaign.fromEmail || (await getSettings()).email,
          status: campaign.status,
          recipients,
        });
        if (problem) return badRequest(problem);

        await buildQueue(id, audience);
        await prisma.campaign.update({
          where: { id },
          data: { status: 'SENDING', startedAt: new Date(), html },
        });
        return json({ ok: true, recipients });
      }

      // One nudge. The screen calls this repeatedly while it is open, and a
      // cron can call it too, so a send finishes whether anybody is watching.
      case 'batch':
        return json(await sendBatch(String(body?.id ?? '')));

      case 'pause': {
        const id = String(body?.id ?? '');
        await prisma.campaign.updateMany({
          where: { id, status: 'SENDING' },
          data: { status: 'PAUSED' },
        });
        return json({ ok: true });
      }

      case 'resume': {
        const id = String(body?.id ?? '');
        await prisma.campaign.updateMany({
          where: { id, status: 'PAUSED' },
          data: { status: 'SENDING' },
        });
        return json({ ok: true });
      }

      case 'stats':
        return json(await campaignStats(String(body?.id ?? '')));

      default:
        return badRequest('Unknown action.');
    }
  } catch (err) {
    return serverError(err);
  }
}

function blocksOf(body: unknown): EmailBlock[] {
  const raw = (body as { blocks?: unknown })?.blocks;
  return Array.isArray(raw) ? (raw as EmailBlock[]) : [];
}

/** The message as it would look, without a person's token in it. */
async function buildPreview(body: unknown) {
  const settings = await getSettings();
  const blocks = blocksOf(body);
  const preheader = String((body as { preheader?: unknown })?.preheader ?? '');
  const brand = await brandBits('https://design-sportswear.com/unsubscribe/preview');
  return { html: renderEmail(blocks, brand, preheader), settings };
}
