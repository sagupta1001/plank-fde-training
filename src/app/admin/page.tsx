import Link from 'next/link';
import { listRequests } from '@/lib/requests';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function AdminOverviewPage() {
  const requests = listRequests();

  const openCount = requests.filter((r) => r.status === 'Open').length;
  const inProgressCount = requests.filter(
    (r) => r.status === 'In Progress'
  ).length;
  const doneCount = requests.filter((r) => r.status === 'Done').length;

  const recentRequests = [...requests]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
    .slice(0, 5);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Overview
        </h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
              Open
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-zinc-950 dark:text-zinc-50">
              {openCount}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
              In Progress
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-zinc-950 dark:text-zinc-50">
              {inProgressCount}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
              Done
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-zinc-950 dark:text-zinc-50">
              {doneCount}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
          Latest requests
        </h2>
        <Link
          href="/requests"
          className="text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50"
        >
          All requests
        </Link>
      </div>

      {recentRequests.length === 0 ? (
        <div className="text-center py-12 border border-zinc-200 dark:border-zinc-800 rounded-lg">
          <p className="text-zinc-500 dark:text-zinc-400 mb-4">
            No requests found.
          </p>
          <Link href="/requests/new">
            <Button variant="outline">Create a request</Button>
          </Link>
        </div>
      ) : (
        <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
              <tr>
                <th className="p-4 font-medium">Request</th>
                <th className="p-4 font-medium">Team</th>
                <th className="p-4 font-medium">Priority</th>
                <th className="p-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {recentRequests.map((req) => (
                <tr
                  key={req.id}
                  className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/50"
                >
                  <td className="p-4 font-medium text-zinc-950 dark:text-zinc-50">
                    <Link
                      href={`/requests/${req.id}`}
                      className="hover:underline"
                    >
                      {req.title}
                    </Link>
                  </td>
                  <td className="p-4 text-zinc-600 dark:text-zinc-400">
                    {req.team}
                  </td>
                  <td className="p-4">
                    <Badge variant="outline">{req.priority}</Badge>
                  </td>
                  <td className="p-4">
                    <Badge
                      variant={
                        req.status === 'Open'
                          ? 'default'
                          : req.status === 'In Progress'
                            ? 'secondary'
                            : 'outline'
                      }
                    >
                      {req.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
