import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { PRIORITY_LABELS, type WorkRequest } from '@/lib/requests';

const priorityVariants = {
  Low: 'outline',
  Medium: 'secondary',
  High: 'destructive',
} as const;

const statusVariants = {
  Open: 'default',
  'In Progress': 'secondary',
  Done: 'outline',
} as const;

export interface RequestsTableProps {
  requests: WorkRequest[];
}

export function RequestsTable({ requests }: RequestsTableProps) {
  if (requests.length === 0) {
    return (
      <div className="rounded-xl border py-12 text-center">
        <p className="mb-4 text-sm text-muted-foreground">No requests found.</p>
        <Link
          href="/requests/new"
          className={cn(buttonVariants({ variant: 'outline' }))}
        >
          Create a request
        </Link>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Request</TableHead>
          <TableHead>Team</TableHead>
          <TableHead>Priority</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {requests.map((request) => (
          <TableRow key={request.id}>
            <TableCell className="font-medium">
              <Link
                href={`/requests/${request.id}`}
                className="hover:underline"
              >
                {request.title}
              </Link>
            </TableCell>
            <TableCell className="capitalize">{request.team}</TableCell>
            <TableCell>
              <Badge variant={priorityVariants[request.priority]}>
                {PRIORITY_LABELS[request.priority]}
              </Badge>
            </TableCell>
            <TableCell>
              <Badge variant={statusVariants[request.status]}>
                {request.status}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
