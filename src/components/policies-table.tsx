import Link from 'next/link';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { Policy } from '@/lib/policies';

export interface PoliciesTableProps {
  policies: Omit<Policy, 'content'>[];
}

export function PoliciesTable({ policies }: PoliciesTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Policy</TableHead>
          <TableHead>Owner</TableHead>
          <TableHead>Updated</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {policies.map(({ slug, title, owner, updated }) => (
          <TableRow key={slug}>
            <TableCell className="font-medium">
              <Link href={`/policies/${slug}`} className="hover:underline">
                {title}
              </Link>
            </TableCell>
            <TableCell>{owner}</TableCell>
            <TableCell className="text-muted-foreground">
              <time dateTime={updated}>{updated}</time>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
