'use client';

import { useActionState } from 'react';
import { submitRequest } from './actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export default function NewRequestPage() {
  const [state, action, pending] = useActionState(submitRequest, null);

  return (
    <main className="p-8 max-w-2xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          New request
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          Describe what you need and which team should pick it up.
        </p>
      </div>

      <form action={action} className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-zinc-900 dark:text-zinc-100 mb-2"
            htmlFor="title"
          >
            Title
          </label>
          <Input id="title" name="title" required placeholder="" />
        </div>

        <div>
          <label
            className="block text-sm font-medium text-zinc-900 dark:text-zinc-100 mb-2"
            htmlFor="details"
          >
            Details
          </label>
          <Textarea
            id="details"
            name="details"
            required
            rows={4}
            placeholder=""
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              className="block text-sm font-medium text-zinc-900 dark:text-zinc-100 mb-2"
              htmlFor="team"
            >
              Team
            </label>
            <Input id="team" name="team" defaultValue="operations" />
          </div>

          <div>
            <label
              className="block text-sm font-medium text-zinc-900 dark:text-zinc-100 mb-2"
              htmlFor="priority"
            >
              Priority
            </label>
            <select
              id="priority"
              name="priority"
              defaultValue="Medium"
              className="w-full border border-zinc-200 dark:border-zinc-800 rounded-md p-2 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:focus:ring-zinc-50"
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </div>
        </div>

        {state?.error && <p className="text-red-500 text-sm">{state.error}</p>}

        <div>
          <Button
            type="submit"
            disabled={pending}
            className="bg-zinc-950 text-zinc-50 hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {pending ? 'Submitting...' : 'Submit request'}
          </Button>
        </div>
      </form>
    </main>
  );
}
