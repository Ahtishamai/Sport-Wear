import { prisma } from '@/lib/db';

/**
 * The open pixel.
 *
 * A one by one transparent GIF that records that a message was displayed.
 * Treated as a hint rather than a fact everywhere it is reported, because a
 * mail client that blocks images never asks for it and one that pre-fetches
 * images asks for it without a person present. It is the best signal
 * available and it is not a good one.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;

  try {
    // Counted every time, but dated only the first, so "when did they read
    // it" stays the answer to that question.
    const send = await prisma.campaignSend.findUnique({
      where: { token },
      select: { id: true, openedAt: true },
    });
    if (send) {
      await prisma.campaignSend.update({
        where: { id: send.id },
        data: { opens: { increment: 1 }, openedAt: send.openedAt ?? new Date() },
      });
    }
  } catch {
    // A picture that fails to be counted is still a picture.
  }

  return new Response(GIF, {
    headers: {
      'content-type': 'image/gif',
      'content-length': String(GIF.length),
      'cache-control': 'no-store, no-cache, must-revalidate, private',
    },
  });
}
