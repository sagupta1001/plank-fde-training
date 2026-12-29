import { setStatus } from '@/app/requests/[id]/actions';
import { Button } from '@/components/ui/button';
import { STATUSES, type WorkRequest } from '@/lib/request-model';

export interface StatusButtonsProps {
  request: Pick<WorkRequest, 'id' | 'status'>;
}

export function StatusButtons({ request }: StatusButtonsProps) {
  return (
    <form aria-label="Change status" className="flex flex-wrap gap-2">
      {STATUSES.filter((status) => status !== request.status).map((status) => (
        <Button
          key={status}
          type="submit"
          formAction={setStatus.bind(null, request.id, status)}
          variant="outline"
        >
          Mark {status.toLowerCase()}
        </Button>
      ))}
    </form>
  );
}
