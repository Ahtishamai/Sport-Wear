'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AdminPage, Button, Card, Input, Select, Textarea, useConfirm, useToast } from './ui';
import { ImageField } from './MediaPicker';
import { api } from '@/lib/admin-client';
import type { EmailBlock } from '@/lib/newsletter-render';
import { SOURCE_LABEL, type SubscriberSource } from '@/lib/newsletter';

/**
 * Writing a campaign and sending it.
 *
 * The preview is an iframe fed the same HTML the send uses, rendered by the
 * server, rather than a React approximation of it. An editor that shows
 * something different from what arrives is worse than no preview, because it
 * is believed.
 */

type Campaign = {
  id: string;
  name: string;
  subject: string;
  preheader: string;
  blocks: unknown;
  status: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  audience: unknown;
  scheduledAt?: string | null;
};

const NEW_BLOCK: Record<string, EmailBlock> = {
  heading: { kind: 'heading', text: 'A heading', level: 1 },
  text: { kind: 'text', html: '<p>Write something here.</p>' },
  image: { kind: 'image', src: '', alt: '' },
  button: { kind: 'button', label: 'See the range', href: 'https://design-sportswear.com/collections' },
  columns: { kind: 'columns', left: '<p>Left</p>', right: '<p>Right</p>' },
  divider: { kind: 'divider' },
  spacer: { kind: 'spacer', size: 24 },
  html: { kind: 'html', html: '<p>Your own HTML.</p>' },
};

const BLOCK_LABEL: Record<string, string> = {
  heading: 'Heading',
  text: 'Text',
  image: 'Image',
  button: 'Button',
  columns: 'Two columns',
  divider: 'Divider',
  spacer: 'Space',
  html: 'HTML',
};

const SOURCES: SubscriberSource[] = ['order', 'payment', 'quote', 'contact', 'manual'];

export function CampaignEditor({
  campaign,
  ready,
  defaultFrom,
}: {
  campaign: Campaign;
  ready: boolean;
  defaultFrom: { name: string; email: string };
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();

  const [f, setF] = useState(() => ({
    name: campaign.name ?? '',
    subject: campaign.subject ?? '',
    preheader: campaign.preheader ?? '',
    fromName: campaign.fromName || defaultFrom.name,
    fromEmail: campaign.fromEmail || defaultFrom.email,
    replyTo: campaign.replyTo || defaultFrom.email,
  }));
  const [blocks, setBlocks] = useState<EmailBlock[]>(() =>
    Array.isArray(campaign.blocks) ? (campaign.blocks as EmailBlock[]) : []
  );
  const [sources, setSources] = useState<SubscriberSource[]>(() => {
    const a = campaign.audience as { sources?: SubscriberSource[] } | null;
    return a?.sources ?? [];
  });

  const [preview, setPreview] = useState('');
  const [wide, setWide] = useState(true);
  const [warnings, setWarnings] = useState<{ what: string; why: string }[]>([]);
  const [recipients, setRecipients] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [drag, setDrag] = useState<number | null>(null);

  const sending = campaign.status === 'SENDING';
  const finished = campaign.status === 'SENT';
  const locked = sending || finished;

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((p) => ({ ...p, [k]: v }));
    setDirty(true);
  };
  const edit = (i: number, patch: Partial<EmailBlock>) => {
    setBlocks((b) => b.map((x, n) => (n === i ? ({ ...x, ...patch } as EmailBlock) : x)));
    setDirty(true);
  };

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

  // The preview is the server's render, debounced so typing does not ask for
  // one per keystroke.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const [p, c] = await Promise.all([
          call({ action: 'preview', blocks, preheader: f.preheader }),
          call({ action: 'check', blocks, preheader: f.preheader, subject: f.subject }),
        ]);
        setPreview(p.html);
        setWarnings(c.warnings ?? []);
      } catch {
        /* the editor still works without a preview */
      }
    }, 450);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [blocks, f.preheader, f.subject, ready, call]);

  useEffect(() => {
    if (!ready) return;
    call({ action: 'audience', audience: { sources } })
      .then((r) => setRecipients(r.recipients))
      .catch(() => setRecipients(null));
  }, [sources, ready, call]);

  async function save() {
    setBusy(true);
    try {
      await api.update('campaigns', campaign.id, {
        ...f,
        blocks: blocks as unknown,
        audience: { sources },
      });
      setDirty(false);
      toast('Saved');
      router.refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    if (!testTo.includes('@')) return toast('Type an address to send it to', 'error');
    setBusy(true);
    try {
      await call({ action: 'test', to: testTo, blocks, preheader: f.preheader, subject: f.subject });
      toast('Test sent to ' + testTo);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send the test', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function startSending() {
    const ok = await confirm({
      title: `Send to ${recipients ?? 0} ${recipients === 1 ? 'person' : 'people'}?`,
      message:
        'This writes to real customers and cannot be taken back once it starts. Send yourself a test first if you have not.',
      items: warnings.map((w) => w.what),
      confirmLabel: 'Send it',
      tone: 'danger',
    });
    if (!ok) return;

    setBusy(true);
    try {
      if (dirty) await save();
      await call({ action: 'start', id: campaign.id });
      toast('Sending has started');
      router.refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not start', 'error');
    } finally {
      setBusy(false);
    }
  }

  const add = (kind: string) => {
    setBlocks((b) => [...b, structuredClone(NEW_BLOCK[kind])]);
    setDirty(true);
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= blocks.length) return;
    setBlocks((b) => {
      const next = [...b];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
    setDirty(true);
  };
  const remove = (i: number) => {
    setBlocks((b) => b.filter((_, n) => n !== i));
    setDirty(true);
  };

  const subjectLeft = useMemo(() => 70 - f.subject.length, [f.subject]);

  return (
    <AdminPage
      width="wide"
      title={f.name || 'Campaign'}
      description="Write it, look at it, send yourself one, then send it to the list."
      back={{ href: '/admin/newsletter', label: 'All campaigns' }}
      actions={
        <>
          <Button onClick={save} disabled={busy || !dirty || locked}>
            {busy ? 'Saving…' : dirty ? 'Save' : 'Saved'}
          </Button>
          {!locked && (
            <Button variant="yellow" onClick={startSending} disabled={busy || !ready}>
              Send to {recipients ?? 0}
            </Button>
          )}
        </>
      }
    >
      {!ready && (
        <Card title="The newsletter tables are not there yet" className="mb-5">
          <p className="text-[14px] text-[#6B6D74]">
            Run <code className="font-mono">scripts/sql/add-newsletter.sql</code> once, in
            phpMyAdmin. It creates five tables and changes nothing that already exists. Until
            then this screen will not save or send.
          </p>
        </Card>
      )}

      {locked && (
        <Card title={finished ? 'This has been sent' : 'This is going out now'} className="mb-5">
          <p className="text-[14px] text-[#6B6D74]">
            {finished
              ? 'What was sent is frozen, so editing it here would be editing something people have already read.'
              : 'Editing is off while it sends, so the message cannot change under the people still waiting for it.'}
          </p>
        </Card>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(420px,640px)] xl:items-start">
        <div className="min-w-0 space-y-5">
          <Card title="What it is">
            <div className="grid gap-4">
              <div>
                <span className="field-label">Name it for yourself</span>
                <Input value={f.name} onChange={(e) => set('name', e.target.value)} disabled={locked} />
              </div>
              <div>
                <span className="field-label">Subject line</span>
                <Input
                  value={f.subject}
                  onChange={(e) => set('subject', e.target.value)}
                  disabled={locked}
                  placeholder="Spring kit is ready"
                />
                <p className="mt-1.5 text-[12px] text-[#6B6D74]">
                  {subjectLeft >= 0
                    ? `${subjectLeft} characters before a phone starts cutting it off.`
                    : `${-subjectLeft} characters too long for a phone.`}
                </p>
              </div>
              <div>
                <span className="field-label">The line after the subject</span>
                <Input
                  value={f.preheader}
                  onChange={(e) => set('preheader', e.target.value)}
                  disabled={locked}
                  placeholder="Twelve new designs, and the price per shirt"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <span className="field-label">From name</span>
                  <Input value={f.fromName} onChange={(e) => set('fromName', e.target.value)} disabled={locked} />
                </div>
                <div>
                  <span className="field-label">Reply to</span>
                  <Input value={f.replyTo} onChange={(e) => set('replyTo', e.target.value)} disabled={locked} />
                </div>
              </div>
            </div>
          </Card>

          <Card title="Who it goes to" description="Leave all of them unticked to write to everybody who has not unsubscribed.">
            <div className="flex flex-wrap gap-2">
              {SOURCES.map((s) => {
                const on = sources.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      setSources((p) => (on ? p.filter((x) => x !== s) : [...p, s]));
                      setDirty(true);
                    }}
                    className={
                      'rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors ' +
                      (on
                        ? 'border-ink bg-ink text-white'
                        : 'border-[#D8D8D3] text-[#6B6D74] hover:border-ink hover:text-ink')
                    }
                  >
                    {SOURCE_LABEL[s]}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-[13px] text-[#6B6D74]">
              {recipients === null
                ? 'Counting…'
                : `${recipients} ${recipients === 1 ? 'person' : 'people'} will get this.`}
            </p>
          </Card>

          <Card title="The message" description="Drag a block by its handle to move it.">
            <div className="space-y-3">
              {blocks.length === 0 && (
                <p className="py-6 text-center text-[13px] text-[#6B6D74]">
                  Nothing in it yet. Add a block below.
                </p>
              )}

              {blocks.map((b, i) => (
                <div
                  key={i}
                  draggable={!locked}
                  onDragStart={() => setDrag(i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (drag !== null && drag !== i) move(drag, i);
                    setDrag(null);
                  }}
                  className={
                    'border bg-white p-3 ' +
                    (drag === i ? 'border-ink opacity-60' : 'border-[#E3E3DF]')
                  }
                >
                  <div className="mb-2.5 flex items-center gap-2">
                    <span className="cursor-grab select-none text-[#6B6D74]" title="Drag to move">
                      ⠿
                    </span>
                    <span className="text-[11px] font-bold uppercase tracking-[.1em] text-[#6B6D74]">
                      {BLOCK_LABEL[b.kind] ?? b.kind}
                    </span>
                    <span className="ml-auto flex items-center gap-1">
                      <Button size="sm" variant="ghost" onClick={() => move(i, i - 1)} disabled={locked || i === 0}>
                        ↑
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => move(i, i + 1)}
                        disabled={locked || i === blocks.length - 1}
                      >
                        ↓
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => remove(i)} disabled={locked}>
                        Remove
                      </Button>
                    </span>
                  </div>
                  <BlockFields block={b} onChange={(patch) => edit(i, patch)} disabled={locked} />
                </div>
              ))}
            </div>

            {!locked && (
              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#EFEFEC] pt-4">
                {Object.keys(NEW_BLOCK).map((k) => (
                  <Button key={k} size="sm" variant="outline" onClick={() => add(k)}>
                    + {BLOCK_LABEL[k]}
                  </Button>
                ))}
              </div>
            )}
          </Card>

          {!locked && (
            <Card title="Send yourself one first" description="The only way to know what it really looks like.">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={testTo}
                  onChange={(e) => setTestTo(e.target.value)}
                  placeholder="you@design-sportswear.com"
                  className="max-w-[320px]"
                />
                <Button variant="outline" onClick={sendTest} disabled={busy || !ready}>
                  Send a test
                </Button>
              </div>
            </Card>
          )}
        </div>

        <div className="min-w-0 space-y-5 xl:sticky xl:top-6">
          {warnings.length > 0 && (
            <Card title={`${warnings.length} thing${warnings.length === 1 ? '' : 's'} worth fixing`}>
              <ul className="space-y-2.5">
                {warnings.map((w) => (
                  <li key={w.what} className="text-[13px]">
                    <span className="font-semibold">{w.what}</span>
                    <span className="block text-[#6B6D74]">{w.why}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card
            title="How it will look"
            description="The same HTML that gets sent, not an approximation of it."
            actions={
              <span className="flex gap-1">
                <Button size="sm" variant={wide ? 'ink' : 'ghost'} onClick={() => setWide(true)}>
                  Desktop
                </Button>
                <Button size="sm" variant={!wide ? 'ink' : 'ghost'} onClick={() => setWide(false)}>
                  Phone
                </Button>
              </span>
            }
          >
            <div className="flex justify-center bg-[#F4F4F2] p-3">
              <iframe
                title="Preview"
                srcDoc={preview}
                sandbox=""
                className="border border-[#E3E3DF] bg-white"
                style={{ width: wide ? '100%' : 390, height: 720, maxWidth: '100%' }}
              />
            </div>
          </Card>
        </div>
      </div>
    </AdminPage>
  );
}

/** The fields one block needs, and no others. */
function BlockFields({
  block,
  onChange,
  disabled,
}: {
  block: EmailBlock;
  onChange: (patch: Partial<EmailBlock>) => void;
  disabled?: boolean;
}) {
  const b = block as Record<string, unknown>;
  const text = (k: string, label: string, placeholder?: string) => (
    <div>
      <span className="field-label">{label}</span>
      <Input
        value={String(b[k] ?? '')}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange({ [k]: e.target.value } as Partial<EmailBlock>)}
      />
    </div>
  );
  const area = (k: string, label: string, rows = 4) => (
    <div>
      <span className="field-label">{label}</span>
      <Textarea
        rows={rows}
        value={String(b[k] ?? '')}
        disabled={disabled}
        onChange={(e) => onChange({ [k]: e.target.value } as Partial<EmailBlock>)}
      />
    </div>
  );

  switch (block.kind) {
    case 'heading':
      return (
        <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
          {text('text', 'Heading')}
          <div>
            <span className="field-label">Size</span>
            <Select
              value={String(block.level ?? 1)}
              disabled={disabled}
              onChange={(e) => onChange({ level: Number(e.target.value) as 1 | 2 } as Partial<EmailBlock>)}
            >
              <option value="1">Large</option>
              <option value="2">Small</option>
            </Select>
          </div>
        </div>
      );
    case 'text':
      return area('html', 'Text — <p>, <strong>, <em> and links are kept', 5);
    case 'html':
      return area('html', 'Your own HTML — scripts and anything a mail client would strip are removed', 6);
    case 'columns':
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          {area('left', 'Left', 4)}
          {area('right', 'Right', 4)}
        </div>
      );
    case 'image':
      return (
        <div className="grid gap-3">
          <div>
            <span className="field-label">Picture</span>
            <ImageField
              value={String(b.src ?? '')}
              onChange={(v) => onChange({ src: v } as Partial<EmailBlock>)}
            />
          </div>
          {text('alt', 'What it shows — read aloud, and shown when pictures are blocked')}
          {text('href', 'Where it links, if anywhere', 'https://design-sportswear.com/collections')}
        </div>
      );
    case 'button':
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          {text('label', 'Button text')}
          {text('href', 'Where it goes')}
        </div>
      );
    case 'spacer':
      return (
        <div className="max-w-[160px]">
          <span className="field-label">Height</span>
          <Input
            type="number"
            value={String(b.size ?? 24)}
            disabled={disabled}
            onChange={(e) => onChange({ size: Number(e.target.value) } as Partial<EmailBlock>)}
          />
        </div>
      );
    default:
      return <p className="text-[13px] text-[#6B6D74]">A line across the message.</p>;
  }
}
