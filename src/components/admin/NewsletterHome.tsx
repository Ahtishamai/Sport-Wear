'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AdminPage, Badge, Button, Card, Table, Td, Th, useConfirm, useToast } from './ui';
import { api } from '@/lib/admin-client';

type Row = {
  id: string;
  name: string;
  subject: string;
  status: string;
  createdAt: string;
  sentCount?: number;
  openRate?: number;
};

type Counts = { subscribed: number; unsubscribed: number; bounced: number; suppressed: number };

const TONE: Record<string, 'green' | 'yellow' | 'neutral' | 'red'> = {
  DRAFT: 'neutral',
  SCHEDULED: 'yellow',
  SENDING: 'yellow',
  SENT: 'green',
  PAUSED: 'yellow',
  FAILED: 'red',
};

/**
 * The newsletter's front page: who is on the list, and what has been sent.
 *
 * It also drives a send that is already running. A campaign goes out a few
 * at a time, nudged by whoever is watching — so leaving this screen open is
 * what finishes it, and the screen says so rather than letting somebody
 * close the tab and wonder why half the list heard nothing.
 */
export function NewsletterHome({
  ready,
  counts,
  campaigns,
}: {
  ready: boolean;
  counts: Counts;
  campaigns: Row[];
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  const call = useCallback(async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/admin/newsletter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.error ?? 'That did not work.');
    return body;
  }, []);

  const sendingNow = campaigns.find((c) => c.status === 'SENDING');

  /*
   * Keeps a running send going for as long as this screen is open.
   *
   * One batch at a time, waiting for each to come back before asking for the
   * next, so the mail server is never asked for two at once.
   */
  useEffect(() => {
    if (!ready || !sendingNow) return;
    let stop = false;

    (async () => {
      while (!stop) {
        try {
          const r = await call({ action: 'batch', id: sendingNow.id });
          setProgress(
            r.done
              ? 'Finished.'
              : `${r.sent} sent in that batch, ${r.remaining} to go. Keep this page open.`
          );
          if (r.done) {
            router.refresh();
            break;
          }
        } catch {
          setProgress('Sending paused: the last batch did not go. It will pick up where it left off.');
          break;
        }
      }
    })();

    return () => {
      stop = true;
    };
  }, [ready, sendingNow, call, router]);

  async function importNow() {
    const ok = await confirm({
      title: 'Build the list from your customers?',
      message:
        'This finds everybody who has ordered, asked for a quote or written to you, and adds them. Anybody who has already unsubscribed stays off.',
      confirmLabel: 'Build it',
    });
    if (!ok) return;

    setBusy(true);
    try {
      const r = await call({ action: 'import' });
      toast(`${r.added} added, ${r.updated} already there, ${r.suppressed} left off`);
      router.refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not build the list', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function newCampaign() {
    setBusy(true);
    try {
      const made = (await api.create('campaigns', {
        name: 'Untitled campaign',
        subject: '',
        status: 'DRAFT',
        blocks: [
          { kind: 'heading', text: 'A heading' },
          { kind: 'text', html: '<p>Write something here.</p>' },
        ],
      })) as { item?: { id?: string }; id?: string };
      const id = made.item?.id ?? made.id;
      if (!id) throw new Error('It saved but gave no id back.');
      router.push(`/admin/newsletter/${id}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not create it', 'error');
      setBusy(false);
    }
  }

  return (
    <AdminPage
      width="wide"
      title="Newsletter"
      description="Your own mailing list, and the campaigns you send to it."
      actions={
        <>
          <Button onClick={importNow} disabled={busy || !ready}>
            Build the list
          </Button>
          <Button variant="yellow" onClick={newCampaign} disabled={busy || !ready}>
            New campaign
          </Button>
        </>
      }
    >
      {!ready ? (
        <Card title="One file to run first">
          <p className="text-[14px] leading-relaxed text-[#6B6D74]">
            The newsletter needs five tables that are not there yet. Run{' '}
            <code className="font-mono text-ink">scripts/sql/add-newsletter.sql</code> once, in
            phpMyAdmin or any MySQL client. It creates them and changes nothing that already
            exists, so there is nothing to undo.
          </p>
          <p className="mt-3 text-[14px] text-[#6B6D74]">
            Nothing here will save or send until then, which is deliberate: half a mailing list
            is worse than none.
          </p>
        </Card>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { label: 'On the list', value: counts.subscribed, href: '/admin/subscribers' },
              { label: 'Unsubscribed', value: counts.unsubscribed, href: '/admin/subscribers?status=UNSUBSCRIBED' },
              { label: 'Bounced', value: counts.bounced, href: '/admin/subscribers?status=BOUNCED' },
              { label: 'Never write to', value: counts.suppressed, href: '/admin/subscribers' },
            ].map((s) => (
              <Link
                key={s.label}
                href={s.href}
                className="border border-[#E3E3DF] bg-white p-4 transition-colors hover:border-ink xl:p-5"
              >
                <div className="font-display text-[26px] font-black leading-none">{s.value}</div>
                <div className="mt-2 text-[11px] font-semibold uppercase tracking-[.09em] text-[#6B6D74]">
                  {s.label}
                </div>
              </Link>
            ))}
          </div>

          {sendingNow && (
            <Card title={`Sending “${sendingNow.name}”`} className="mb-5">
              <p className="text-[14px] text-[#6B6D74]">
                {progress ?? 'Starting…'}
              </p>
              <Button
                className="mt-3"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await call({ action: 'pause', id: sendingNow.id });
                  router.refresh();
                }}
              >
                Pause it
              </Button>
            </Card>
          )}

          <Card title="Campaigns">
            {campaigns.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[#6B6D74]">
                Nothing yet. Build the list, then write the first one.
              </p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Campaign</Th>
                    <Th>Subject</Th>
                    <Th>Status</Th>
                    <Th>Sent</Th>
                    <Th>Opened</Th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map((c) => (
                    <tr key={c.id}>
                      <Td className="font-semibold">
                        <Link href={`/admin/newsletter/${c.id}`} className="hover:underline">
                          {c.name || 'Untitled'}
                        </Link>
                      </Td>
                      <Td className="text-[13px]">
                        <span className="block max-w-[220px] truncate text-[#6B6D74]">
                          {c.subject || '—'}
                        </span>
                      </Td>
                      <Td>
                        <Badge tone={TONE[c.status] ?? 'neutral'}>{c.status.toLowerCase()}</Badge>
                      </Td>
                      <Td className="text-[13px]">{c.sentCount ?? 0}</Td>
                      <Td className="text-[13px]">
                        {c.sentCount ? `${c.openRate ?? 0}%` : '—'}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      )}
    </AdminPage>
  );
}
