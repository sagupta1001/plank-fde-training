import Link from 'next/link';
import { listRequests } from '@/lib/requests';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function RequestsPage() {
  const requests = listRequests();

  return (
    <main className="p-8 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Requests
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Manage and view submitted work requests.
          </p>
        </div>
        <Link href="/requests/new">
          <Button className="bg-zinc-950 text-zinc-50 hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200">
            New request
          </Button>
        </Link>
      </div>

      {requests.length === 0 ? (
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
                <th className="p-4 font-medium">Title</th>
                <th className="p-4 font-medium">Team</th>
                <th className="p-4 font-medium">Priority</th>
                <th className="p-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {requests.map((req) => (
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
                      variant={req.status === 'Open' ? 'default' : 'secondary'}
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
    </main>
  );
}
