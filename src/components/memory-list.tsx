import { forgetEverything, forgetMemory } from '@/app/settings/actions';
import { Button } from '@/components/ui/button';
import { MEMORY_KINDS, type StoredMemory } from '@/lib/memory';

const KIND_LABELS: Record<StoredMemory['kind'], string> = {
  preference: 'Preferences',
  entity: 'People, teams and systems',
  case: 'Cases',
};

export interface MemoryListProps {
  memories: StoredMemory[];
}

/** What WorkBot remembers, grouped by kind, with buttons to forget it. */
export function MemoryList({ memories }: MemoryListProps) {
  if (memories.length === 0) {
    return <p className="text-sm">WorkBot remembers nothing about you yet.</p>;
  }

  const groups = MEMORY_KINDS.map((kind) => ({
    kind,
    items: memories.filter((memory) => memory.kind === kind),
  })).filter(({ items }) => items.length > 0);

  return (
    <form className="grid gap-8">
      {groups.map(({ kind, items }) => (
        <section key={kind} aria-labelledby={`memory-${kind}`}>
          <h3
            id={`memory-${kind}`}
            className="mb-2 text-sm font-medium text-muted-foreground"
          >
            {KIND_LABELS[kind]}
          </h3>
          <ul>
            {items.map(({ id, text }) => (
              <li
                key={id}
                className="flex items-center justify-between gap-4 py-1.5 text-sm"
              >
                <span className="min-w-0 wrap-anywhere">{text}</span>
                <Button
                  type="submit"
                  formAction={forgetMemory.bind(null, id)}
                  variant="ghost"
                  size="sm"
                  aria-label={`Forget: ${text}`}
                >
                  Forget
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <Button
        type="submit"
        formAction={forgetEverything}
        variant="outline"
        className="justify-self-start"
      >
        Forget everything
      </Button>
    </form>
  );
}
