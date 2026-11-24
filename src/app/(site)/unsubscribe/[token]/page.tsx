import type { Metadata } from 'next';
import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { resubscribe, unsubscribe } from '@/lib/newsletter-db';

/**
 * The way out.
 *
 * One page, no account, no sign in, no "are you sure" that hides the button.
 * Somebody who has asked to stop hearing from a shop has already decided,
 * and a shop that makes that hard is a shop that gets reported as spam
 * instead — which costs it every other address it holds.
 *
 * Rendered fresh every time and never indexed. The token is theirs alone.
 */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: 'Unsubscribe' },
  robots: { index: false, follow: false },
};

async function stop(formData: FormData) {
  'use server';
  const token = String(formData.get('token') ?? '');
  await unsubscribe(token);
  revalidatePath(`/unsubscribe/${token}`);
}

async function start(formData: FormData) {
  'use server';
  const token = String(formData.get('token') ?? '');
  await resubscribe(token);
  revalidatePath(`/unsubscribe/${token}`);
}

export default async function UnsubscribePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const settings = await getSettings();

  let person: { email: string; status: string } | null = null;
  try {
    person = await prisma.subscriber.findUnique({
      where: { token },
      select: { email: true, status: true },
    });
  } catch {
    // The table may not exist yet. Say something true rather than crash.
    person = null;
  }

  const gone = person?.status === 'UNSUBSCRIBED';

  return (
    <section className="gutter py-16 md:py-24">
      <div className="max-w-[560px]">
        {!person ? (
          <>
            <h1 className="h-display text-[clamp(24px,3vw,34px)] leading-[1.1]">
              That link has expired
            </h1>
            <p className="mt-4 text-[16px] leading-relaxed text-body">
              We could not match it to anybody. If you are still getting emails from us, reply
              to one of them and we will take you off by hand, the same day.
            </p>
            {settings.email && (
              <p className="mt-3 text-[15px]">
                <a className="underline underline-offset-2" href={`mailto:${settings.email}`}>
                  {settings.email}
                </a>
              </p>
            )}
          </>
        ) : gone ? (
          <>
            <h1 className="h-display text-[clamp(24px,3vw,34px)] leading-[1.1]">
              You are unsubscribed
            </h1>
            <p className="mt-4 text-[16px] leading-relaxed text-body">
              We will not send <strong className="text-ink">{person.email}</strong> any more
              newsletters. You will still get emails about an order you place, because those
              are not marketing.
            </p>
            <form action={start} className="mt-7">
              <input type="hidden" name="token" value={token} />
              <button type="submit" className="btn btn-outline">
                Actually, put me back on
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className="h-display text-[clamp(24px,3vw,34px)] leading-[1.1]">
              Stop sending me newsletters
            </h1>
            <p className="mt-4 text-[16px] leading-relaxed text-body">
              This takes <strong className="text-ink">{person.email}</strong> off the list
              straight away. One press, nothing else to fill in.
            </p>
            <form action={stop} className="mt-7">
              <input type="hidden" name="token" value={token} />
              <button type="submit" className="btn btn-yellow">
                Unsubscribe me
              </button>
            </form>
            <p className="mt-5 text-[14px] text-body">
              You will still hear from us about an order you have placed. Those are not
              newsletters and this does not stop them.
            </p>
          </>
        )}

        <p className="mt-10 text-[14px]">
          <Link href="/" className="underline underline-offset-2">
            Go to {settings.siteName}
          </Link>
        </p>
      </div>
    </section>
  );
}
