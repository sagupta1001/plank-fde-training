import { changeRequestStatus } from '@/app/requests/[id]/actions';
import { Button } from '@/components/ui/button';
import { STATUSES, type WorkRequest } from '@/lib/requests';

export interface StatusButtonsProps {
  request: Pick<WorkRequest, 'id' | 'status'>;
}

export function StatusButtons({ request }: StatusButtonsProps) {
  return (
    <form
      action={changeRequestStatus}
      aria-label="Change status"
      className="flex flex-wrap gap-2"
    >
      <input type="hidden" name="id" value={request.id} />
      {STATUSES.filter((status) => status !== request.status).map((status) => (
        <Button
          key={status}
          type="submit"
          name="status"
          value={status}
          variant="outline"
        >
          Mark {status.toLowerCase()}
        </Button>
      ))}
    </form>
  );
}
