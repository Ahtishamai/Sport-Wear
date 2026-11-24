import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { siteBase } from '@/lib/seo';

/**
 * A followed link.
 *
 * Counts the click and then sends the reader where they were going. The
 * sending happens whatever the counting does: a tracking table is not a
 * reason for a link in an email to fail, and a reader who taps a button and
 * lands on an error page is a reader lost for a statistic.
 *
 * Only http addresses are followed. The destination arrives in the query, so
 * without that check this would be an open redirect with the shop's name on
 * it, which is how a domain ends up in a phishing filter.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const base = siteBase();
  const asked = new URL(req.url).searchParams.get('u') ?? '';

  let target = base;
  try {
    const url = new URL(asked);
    if (url.protocol === 'http:' || url.protocol === 'https:') target = url.toString();
  } catch {
    /* not an address; the front page it is */
  }

  try {
    const send = await prisma.campaignSend.findUnique({
      where: { token },
      select: { id: true, clickedAt: true },
    });
    if (send) {
      await prisma.campaignSend.update({
        where: { id: send.id },
        data: { clicks: { increment: 1 }, clickedAt: send.clickedAt ?? new Date() },
      });
      await prisma.campaignClick.create({ data: { sendId: send.id, url: target.slice(0, 512) } });
    }
  } catch {
    /* the reader goes on regardless */
  }

  return NextResponse.redirect(target, 302);
}
