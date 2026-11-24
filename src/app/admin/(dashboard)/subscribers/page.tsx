import { tablesReady } from '@/lib/newsletter-db';
import { SubscribersView } from '@/components/admin/SubscribersView';

export const dynamic = 'force-dynamic';

export default async function SubscribersPage() {
  return <SubscribersView ready={await tablesReady()} />;
}
