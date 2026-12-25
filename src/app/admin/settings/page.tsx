import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AdminSettingsPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 mb-8">
        Settings
      </h1>
      <Card>
        <CardHeader>
          <CardTitle>Admin Settings</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Admin settings configuration goes here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
