'use client';

import { useActionState } from 'react';
import { submitRequest } from '@/app/requests/new/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';

type Option = { value: string; label: string };

function FieldError({ id, errors }: { id: string; errors?: string[] }) {
  if (!errors?.length) return null;
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {errors.join(', ')}
    </p>
  );
}

export interface RequestFormProps {
  teams: readonly string[];
  priorities: Option[];
  defaultPriority: string;
}

export function RequestForm({
  teams,
  priorities,
  defaultPriority,
}: RequestFormProps) {
  const [state, action, pending] = useActionState(submitRequest, null);
  const errors = state?.fieldErrors;
  // React resets the form after each submission, so restore what was entered.
  const values = state?.values;

  // Links each control to the error rendered under it.
  const errorProps = (field: keyof NonNullable<typeof errors>) => ({
    'aria-invalid': errors?.[field] ? true : undefined,
    'aria-describedby': errors?.[field] ? `${field}-error` : undefined,
  });

  return (
    <form action={action} className="grid max-w-xl gap-5">
      <div className="grid gap-2">
        <Label htmlFor="title">Title</Label>
        <Input
          id="title"
          name="title"
          required
          defaultValue={values?.title}
          {...errorProps('title')}
        />
        <FieldError id="title-error" errors={errors?.title} />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="details">Details</Label>
        <Textarea
          id="details"
          name="details"
          required
          defaultValue={values?.details}
          {...errorProps('details')}
        />
        <FieldError id="details-error" errors={errors?.details} />
      </div>

      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <Label htmlFor="team">Team</Label>
          <NativeSelect
            // A select only reads defaultValue when it mounts.
            key={values?.team}
            id="team"
            name="team"
            defaultValue={values?.team}
            className="w-full"
            {...errorProps('team')}
          >
            {teams.map((team) => (
              <NativeSelectOption key={team} value={team}>
                {team}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldError id="team-error" errors={errors?.team} />
        </div>

        <div className="grid content-start gap-2">
          <Label htmlFor="priority">Priority</Label>
          <NativeSelect
            key={values?.priority}
            id="priority"
            name="priority"
            defaultValue={values?.priority ?? defaultPriority}
            className="w-full"
            {...errorProps('priority')}
          >
            {priorities.map(({ value, label }) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldError id="priority-error" errors={errors?.priority} />
        </div>
      </div>

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}

      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? 'Submitting...' : 'Submit request'}
      </Button>
    </form>
  );
}
