'use client';

import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { Spec, StateModel } from '@json-render/core';
import {
  ActionProvider,
  createStateStore,
  defineRegistry,
  JSONUIProvider,
  Renderer,
  useBoundProp,
  useStateStore,
  useStateValue,
  type ComponentContext,
  type SetState,
} from '@json-render/react';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import {
  BarChart,
  LineChart,
  PieChart,
  type ChartPoint,
} from '@/components/charts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from '@/components/ui/progress';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { catalog } from '@/lib/catalog';
import { mergeState } from '@/lib/merge-state';
import { safeSpec } from '@/lib/safe-spec';
import { submitRequest, type Submission } from '@/lib/submit-request';
import { cn } from '@/lib/utils';

type Context<Name extends keyof typeof catalog.data.components> =
  ComponentContext<typeof catalog, Name>;

const GAPS = { small: 'gap-2', medium: 'gap-4', large: 'gap-6' };

const COLUMNS = {
  2: 'md:grid-cols-2',
  3: 'md:grid-cols-3',
  4: 'grid-cols-2 md:grid-cols-4',
};

const BADGE_TONES = {
  neutral: 'bg-secondary text-secondary-foreground',
  info: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
  success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  warning: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  danger: 'bg-destructive/10 text-destructive',
};

const ALERT_TONES = {
  neutral: { Icon: InfoIcon, color: '' },
  info: { Icon: InfoIcon, color: '*:[svg]:text-blue-600' },
  success: { Icon: CircleCheckIcon, color: '*:[svg]:text-emerald-600' },
  warning: { Icon: TriangleAlertIcon, color: '*:[svg]:text-amber-600' },
  danger: { Icon: CircleAlertIcon, color: '*:[svg]:text-destructive' },
};

/**
 * A list prop, or an empty list while the state it reads has yet to stream in.
 * An element that throws stays hidden, even once its state is there.
 */
function list<Item>(value: Item[] | null | undefined): Item[] {
  return Array.isArray(value) ? value.filter((item) => item != null) : [];
}

const points = <Point extends ChartPoint>(data: Point[] | null | undefined) =>
  list(data).map((point) => ({ ...point, value: Number(point.value) || 0 }));

/** The box that Card and Form share. */
function Box({
  title,
  description,
  children,
}: {
  title: string | null;
  description: string | null;
  children: React.ReactNode;
}) {
  return (
    <Card className="min-w-0">
      {(title || description) && (
        <CardHeader>
          {title && <CardTitle>{title}</CardTitle>}
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
      )}
      <CardContent className="grid gap-4">{children}</CardContent>
    </Card>
  );
}

/**
 * Says how filing the request went. The form shows it itself, so that it never
 * depends on the model to add an alert.
 */
function SubmissionStatus() {
  const submission = useStateValue('/submission') as Submission | undefined;
  switch (submission?.status) {
    case 'sending':
      return (
        <p role="status" className="text-sm text-muted-foreground">
          Filing the request...
        </p>
      );
    case 'filed':
      return (
        <Alert className={ALERT_TONES.success.color}>
          <CircleCheckIcon />
          <AlertTitle>Request filed</AlertTitle>
          <AlertDescription>
            <Link href={`/requests/${submission.id}`}>{submission.title}</Link>
          </AlertDescription>
        </Alert>
      );
    case 'failed':
      return (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Request not filed</AlertTitle>
          <AlertDescription>{submission.message}</AlertDescription>
        </Alert>
      );
    default:
      return null;
  }
}

function TabsControl({ props, bindings }: Context<'Tabs'>) {
  const [value, setValue] = useBoundProp(props.value, bindings?.value);
  return (
    <Tabs value={value ?? null} onValueChange={setValue}>
      <TabsList>
        {list(props.tabs).map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value}>
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

function InputField({ props, bindings }: Context<'Input'>) {
  const id = useId();
  const [value, setValue] = useBoundProp(props.value, bindings?.value);
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{props.label}</Label>
      <Input
        id={id}
        type={props.type}
        placeholder={props.placeholder ?? undefined}
        value={value ?? ''}
        onChange={(event) => setValue(event.target.value)}
      />
    </div>
  );
}

function TextareaField({ props, bindings }: Context<'Textarea'>) {
  const id = useId();
  const [value, setValue] = useBoundProp(props.value, bindings?.value);
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{props.label}</Label>
      <Textarea
        id={id}
        placeholder={props.placeholder ?? undefined}
        value={value ?? ''}
        onChange={(event) => setValue(event.target.value)}
      />
    </div>
  );
}

function SelectField({ props, bindings }: Context<'Select'>) {
  const id = useId();
  const [value, setValue] = useBoundProp(props.value, bindings?.value);
  const options = list(props.options);
  const known = options.some((option) => option.value === value);
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{props.label}</Label>
      <NativeSelect
        id={id}
        className="w-full"
        value={known ? (value ?? '') : ''}
        onChange={(event) => setValue(event.target.value)}
      >
        {/* Otherwise the first option looks chosen while the state is empty. */}
        {!known && (
          <NativeSelectOption value="" disabled>
            Choose one
          </NativeSelectOption>
        )}
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

function CheckboxField({ props, bindings }: Context<'Checkbox'>) {
  const [checked, setChecked] = useBoundProp(props.checked, bindings?.checked);
  return (
    <Label>
      <input
        type="checkbox"
        className="size-4 accent-primary"
        checked={checked ?? false}
        onChange={(event) => setChecked(event.target.checked)}
      />
      {props.label}
    </Label>
  );
}

/** A submission in the state, with the values it was made with. */
type SubmittedValues = Submission & { values?: string };

/** Draws each component of the catalog. tsc fails when one is missing. */
export const { registry, handlers } = defineRegistry(catalog, {
  components: {
    Page: ({ props, children }) => (
      <section className="grid gap-6">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            {props.title}
          </h2>
          {props.description && (
            <p className="mt-1 text-sm text-muted-foreground">
              {props.description}
            </p>
          )}
        </div>
        {children}
      </section>
    ),
    Stack: ({ props, children }) => (
      <div
        className={cn(
          'flex min-w-0',
          props.direction === 'horizontal'
            ? 'flex-wrap items-center'
            : 'flex-col',
          GAPS[props.gap ?? 'medium']
        )}
      >
        {children}
      </div>
    ),
    Grid: ({ props, children }) => (
      <div className={cn('grid gap-4', COLUMNS[props.columns])}>{children}</div>
    ),
    Card: ({ props, children }) => <Box {...props}>{children}</Box>,
    Heading: ({ props }) =>
      // The page's own title is an h2, so these come under it.
      props.level === 3 ? (
        <h4 className="text-sm font-medium">{props.text}</h4>
      ) : (
        <h3 className="font-semibold tracking-tight">{props.text}</h3>
      ),
    Text: ({ props }) => (
      <p
        className={cn(
          'text-sm',
          props.tone === 'muted' && 'text-muted-foreground'
        )}
      >
        {props.text}
      </p>
    ),
    Metric: ({ props }) => (
      <div className="min-w-0 text-sm">
        <p className="text-muted-foreground">{props.label}</p>
        <p className="mt-1 text-3xl font-semibold tracking-tight">
          {props.value}
        </p>
        {props.detail && (
          <p className="mt-1 text-xs text-muted-foreground">{props.detail}</p>
        )}
      </div>
    ),
    Progress: ({ props }) => (
      <Progress value={props.value ?? 0}>
        <ProgressLabel>{props.label}</ProgressLabel>
        <ProgressValue />
      </Progress>
    ),
    Badge: ({ props }) => (
      <Badge className={BADGE_TONES[props.tone]}>{props.label}</Badge>
    ),
    Alert: ({ props }) => {
      const { Icon, color } = ALERT_TONES[props.tone] ?? ALERT_TONES.neutral;
      return (
        <Alert className={color}>
          <Icon />
          <AlertTitle>{props.title}</AlertTitle>
          {props.message && (
            <AlertDescription>{props.message}</AlertDescription>
          )}
        </Alert>
      );
    },
    Table: ({ props }) => (
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {list(props.columns).map(({ key, label }) => (
              <TableHead key={key}>{label}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {list(props.rows).map((row, index) => (
            <TableRow key={index}>
              {list(props.columns).map(({ key }) => (
                <TableCell key={key}>{row[key]}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    ),
    BarChart: ({ props }) => (
      <BarChart title={props.title} data={points(props.data)} />
    ),
    LineChart: ({ props }) => (
      <LineChart title={props.title} data={points(props.data)} />
    ),
    PieChart: ({ props }) => (
      <PieChart title={props.title} data={points(props.data)} />
    ),
    Timeline: ({ props }) => (
      <ol className="ml-1 border-l text-sm">
        {list(props.items).map(({ title, date, description }, index) => (
          <li key={index} className="relative pb-6 pl-6 last:pb-0">
            <span
              aria-hidden="true"
              className="absolute top-1.5 -left-1 size-2 rounded-full bg-primary"
            />
            {date && <p className="text-xs text-muted-foreground">{date}</p>}
            <p className="font-medium">{title}</p>
            {description && (
              <p className="mt-1 text-muted-foreground">{description}</p>
            )}
          </li>
        ))}
      </ol>
    ),
    Tabs: (context) => <TabsControl {...context} />,
    Form: ({ props, children }) => (
      // Enter would otherwise submit the form, and so reload the page.
      <form onSubmit={(event) => event.preventDefault()}>
        <Box {...props}>
          {children}
          <SubmissionStatus />
        </Box>
      </form>
    ),
    Input: (context) => <InputField {...context} />,
    Textarea: (context) => <TextareaField {...context} />,
    Select: (context) => <SelectField {...context} />,
    Checkbox: (context) => <CheckboxField {...context} />,
    Button: ({ props, emit }) => (
      <Button
        type="button"
        variant={props.variant === 'secondary' ? 'outline' : 'default'}
        className="justify-self-start"
        onClick={() => emit('press')}
      >
        {props.label}
      </Button>
    ),
  },
  actions: {
    submit_request: async (params, setState, state) => {
      // Another press must not file the same values twice, neither while the
      // first is on its way nor after it.
      const values = JSON.stringify(params);
      const last = state.submission as SubmittedValues | undefined;
      if (last?.status === 'sending') return;
      if (last?.status === 'filed' && last.values === values) return;
      const report = (submission: Submission) =>
        setState((previous) => ({
          ...previous,
          submission: { ...submission, values },
        }));
      report({ status: 'sending' });
      report(await submitRequest(params));
    },
  },
});

/** The changes to the store that turn one state into the other. */
function toUpdates(from: StateModel, to: StateModel) {
  const keys = new Set([...Object.keys(from), ...Object.keys(to)]);
  // A store path is a JSON Pointer, which escapes these two characters.
  const toPath = (key: string) =>
    `/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;
  return Object.fromEntries([...keys].map((key) => [toPath(key), to[key]]));
}

/** Runs the actions. Their handlers need the store, so it sits inside it. */
function Actions({ children }: { children: React.ReactNode }) {
  const { update, getSnapshot } = useStateStore();
  const [actionHandlers] = useState(() => {
    const setState: SetState = (updater) => {
      const current = getSnapshot();
      update(toUpdates(current, updater(current)));
    };
    return handlers(() => setState, getSnapshot);
  });
  return <ActionProvider handlers={actionHandlers}>{children}</ActionProvider>;
}

export interface GeneratedUIProps {
  spec: Spec | null;
  /** Whether more of the page is still to come. */
  streaming?: boolean;
}

/** Draws a page that the model wrote, as far as it has arrived. */
export const GeneratedUI = memo(function GeneratedUI({
  spec,
  streaming = false,
}: GeneratedUIProps) {
  const [store] = useState(() => createStateStore({}));
  const copied = useRef<Record<string, unknown>>({});
  const page = useMemo(() => spec && safeSpec(spec), [spec]);

  // The provider's own store misses a patch that changes an array in place, so
  // this copies the state itself. It keeps what the user has typed when another
  // part of the page streams in.
  useEffect(() => {
    const next = structuredClone(spec?.state ?? {});
    const merged = mergeState(store.getSnapshot(), copied.current, next);
    copied.current = next;
    store.update(toUpdates(store.getSnapshot(), merged as StateModel));
  }, [spec, store]);

  // The outcome belongs to the form as it was before this edit.
  useEffect(() => {
    if (streaming) store.set('/submission', undefined);
  }, [streaming, store]);

  return (
    <JSONUIProvider registry={registry} store={store}>
      <Actions>
        <Renderer spec={page} registry={registry} loading={streaming} />
      </Actions>
    </JSONUIProvider>
  );
});
