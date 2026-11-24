import { notFound } from 'next/navigation';
import { plain, prisma } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { tablesReady } from '@/lib/newsletter-db';
import { CampaignEditor } from '@/components/admin/CampaignEditor';

export const dynamic = 'force-dynamic';

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ready = await tablesReady();
  const settings = await getSettings();

  if (!ready) {
    return (
      <CampaignEditor
        ready={false}
        defaultFrom={{ name: settings.siteName, email: settings.email }}
        campaign={{
          id,
          name: 'New campaign',
          subject: '',
          preheader: '',
          blocks: [],
          status: 'DRAFT',
          fromName: '',
          fromEmail: '',
          replyTo: '',
          audience: null,
        }}
      />
    );
  }

  const campaign = await prisma.campaign.findUnique({ where: { id } });
  if (!campaign) notFound();

  return (
    <CampaignEditor
      ready
      defaultFrom={{ name: settings.siteName, email: settings.email }}
      campaign={plain(campaign) as never}
    />
  );
}
