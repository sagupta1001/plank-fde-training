import { PageTitle } from '@/components/page-title';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { config } from '@/lib/config';

export const metadata = {
  title: 'WorkBot | Settings',
  description:
    'View and update your application settings for the WorkBot AI assistant.',
  openGraph: {
    title: 'WorkBot Settings',
    description:
      'View and update your application settings for the WorkBot AI assistant.',
    url: 'https://example.com/settings',
    images: [
      {
        url: 'https://example.com/og-image.jpg',
        alt: 'WorkBot Settings',
        width: 1200,
        height: 630,
      },
    ],
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'WorkBot Settings',
    description:
      'View and update your application settings for the WorkBot AI assistant.',
  },
};

export default function SettingsPage() {
  return (
    <>
      <PageTitle>Settings</PageTitle>
      <Card className="mt-8 max-w-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Deployment
            <Badge variant="secondary">{config.environment}</Badge>
          </CardTitle>
          <CardDescription>
            The environment this instance runs in and the commit it serves.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="flex gap-8">
            <dt className="text-muted-foreground">Commit</dt>
            <dd className="font-mono">{config.commit}</dd>
          </dl>
        </CardContent>
      </Card>
    </>
  );
}
