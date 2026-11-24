'use client';

import { AdminPage, Card } from './ui';
import { ResourceManager } from './ResourceManager';
import type { Field } from '@/lib/blocks/types';

const FIELDS: Field[] = [
  {
    name: 'status',
    label: 'On the list?',
    type: 'select',
    width: 'half',
    default: 'SUBSCRIBED',
    options: [
      { label: 'Subscribed', value: 'SUBSCRIBED' },
      { label: 'Unsubscribed', value: 'UNSUBSCRIBED' },
      { label: 'Bounced', value: 'BOUNCED' },
      { label: 'Complained', value: 'COMPLAINED' },
    ],
    help: 'Taking somebody off stops campaigns reaching them. It does not stop emails about an order they place, which are not marketing.',
  },
  { name: 'name', label: 'Name', type: 'text', width: 'half', default: '' },
];

export function SubscribersView({ ready }: { ready: boolean }) {
  return (
    <AdminPage
      width="wide"
      title="Mailing list"
      description="Everybody the shop may write to, and why it may. Built from people who have ordered, asked for a quote or sent a message — nothing is imported from anywhere else."
    >
      {ready ? (
        <ResourceManager
          resource="subscribers"
          fields={FIELDS}
          title="Subscribers"
          singularLabel="subscriber"
          rowTitle={(r) => String(r.email)}
          rowMeta={(r) => {
            const status = String(r.status ?? '').toLowerCase();
            const source = String(r.source ?? '');
            const sent = r.lastSentAt
              ? 'last written to ' + new Date(String(r.lastSentAt)).toLocaleDateString()
              : 'never written to';
            return `${status} · ${source} · ${sent}`;
          }}
        />
      ) : (
        <Card title="One file to run first">
          <p className="text-[14px] leading-relaxed text-[#6B6D74]">
            The mailing list needs five tables that are not there yet. Run{' '}
            <code className="font-mono text-ink">scripts/sql/add-newsletter.sql</code> once, in
            phpMyAdmin or any MySQL client. It creates them and changes nothing that already
            exists.
          </p>
        </Card>
      )}
    </AdminPage>
  );
}
