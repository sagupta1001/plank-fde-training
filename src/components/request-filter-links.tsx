import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { STATUSES, TEAMS, type RequestFilters } from '@/lib/request-model';
import { cn } from '@/lib/utils';

const rows = [
  { key: 'team', label: 'Filter by team', all: 'All Teams', options: TEAMS },
  {
    key: 'status',
    label: 'Filter by status',
    all: 'All Statuses',
    options: STATUSES,
  },
] as const;

function requestsHref({ team, status }: RequestFilters) {
  const params = new URLSearchParams();
  if (team) params.set('team', team);
  if (status) params.set('status', status);
  const query = params.toString();
  return query ? `/requests?${query}` : '/requests';
}

export interface RequestFilterLinksProps {
  filters: RequestFilters;
}

export function RequestFilterLinks({ filters }: RequestFilterLinksProps) {
  return (
    <div className="mb-6 space-y-2">
      {rows.map(({ key, label, all, options }) => (
        <nav
          key={key}
          aria-label={label}
          className="flex flex-wrap items-center gap-1"
        >
          {[undefined, ...options].map((option) => {
            const selected = filters[key] === option;
            return (
              <Link
                key={option ?? 'all'}
                href={requestsHref({ ...filters, [key]: option })}
                aria-current={selected ? 'true' : undefined}
                className={cn(
                  buttonVariants({
                    variant: selected ? 'secondary' : 'ghost',
                    size: 'sm',
                  }),
                  'capitalize'
                )}
              >
                {option ?? all}
              </Link>
            );
          })}
        </nav>
      ))}
    </div>
  );
}
