import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
    <div className="flex flex-1 items-center justify-center p-6 bg-zinc-50 dark:bg-black min-h-screen">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Application Settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-medium text-zinc-900 dark:text-zinc-100">
              Environment:
            </span>
            <Badge variant="outline">{config.environment}</Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-medium text-zinc-900 dark:text-zinc-100">
              Commit SHA:
            </span>
            <code className="rounded bg-zinc-100 px-2 py-1 font-mono text-sm dark:bg-zinc-800">
              {config.commit}
            </code>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
