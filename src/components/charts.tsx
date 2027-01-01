import { SLICE_COLORS, type SliceColor } from '@/lib/catalog';

export type ChartPoint = { label: string; value: number };

export interface ChartProps {
  title?: string | null;
  data: ChartPoint[];
}

export type Slice = ChartPoint & { color?: SliceColor | null };

export interface PieChartProps {
  title?: string | null;
  data: Slice[];
}

/** More slices than this are hard to compare, so the last ones are joined. */
const MAX_SLICES = 5;

/** Neighbours in this order are told apart by colour-blind readers. */
const COLOR_CLASSES: Record<SliceColor, string> = {
  blue: 'text-[#257de0] dark:text-[#338ced]',
  orange: 'text-[#f47230] dark:text-[#e76624]',
  teal: 'text-[#00b894] dark:text-[#00a888]',
  yellow: 'text-[#f2a600] dark:text-[#d28e05]',
  pink: 'text-[#ee7fac] dark:text-[#e24d8b]',
  green: 'text-[#008a17] dark:text-[#0aac23]',
  purple: 'text-[#6a4ce2] dark:text-[#9887ef]',
  red: 'text-[#ec4647] dark:text-[#eb6263]',
  gray: 'text-neutral-400 dark:text-neutral-500',
};

const format = (value: number) => value.toLocaleString('en-US');

function Figure({
  title,
  empty,
  children,
}: {
  title?: string | null;
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <figure className="min-w-0 text-sm">
      {title && <figcaption className="mb-3 font-medium">{title}</figcaption>}
      {empty ? <p className="text-muted-foreground">No data.</p> : children}
    </figure>
  );
}

export function BarChart({ title, data }: ChartProps) {
  const max = Math.max(0, ...data.map(({ value }) => value));
  return (
    <Figure title={title} empty={data.length === 0}>
      <ul className="grid gap-2.5">
        {data.map(({ label, value }, index) => (
          <li
            key={index}
            className="grid grid-cols-[minmax(0,2fr)_minmax(0,4fr)_auto] items-center gap-4"
          >
            <span className="truncate text-muted-foreground" title={label}>
              {label}
            </span>
            <span aria-hidden="true">
              <span
                className="block h-3 rounded-r bg-primary transition-[width]"
                style={{ width: max && `${(Math.max(0, value) / max) * 100}%` }}
              />
            </span>
            <span className="min-w-8 text-right tabular-nums">
              {format(value)}
            </span>
          </li>
        ))}
      </ul>
    </Figure>
  );
}

export function LineChart({ title, data }: ChartProps) {
  const values = data.map(({ value }) => value);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  // In percent of the plot, so that it fits any width.
  const points = data.map(({ label, value }, index) => ({
    label,
    value,
    x: data.length > 1 ? (index / (data.length - 1)) * 100 : 50,
    y: max === min ? 100 : ((max - value) / (max - min)) * 100,
  }));

  return (
    <Figure title={title} empty={data.length === 0}>
      <div aria-hidden="true" className="flex gap-3 text-muted-foreground">
        <div className="flex flex-col justify-between text-right text-xs tabular-nums">
          <span className="-translate-y-1/2">{format(max)}</span>
          <span className="translate-y-1/2">{format(min)}</span>
        </div>
        <div className="relative mx-2 h-40 min-w-0 flex-1 border-y">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible text-primary"
          >
            <polyline
              points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {points.map(({ label, value, x, y }, index) => (
            // Larger than its dot, so that it is easy to point at.
            <span
              key={index}
              className="group absolute flex size-6 -translate-1/2 items-center justify-center"
              style={{ left: `${x}%`, top: `${y}%` }}
            >
              <span className="size-2 rounded-full bg-primary ring-2 ring-card" />
              <span className="pointer-events-none absolute bottom-full z-10 hidden rounded-md bg-primary px-2 py-1 text-xs whitespace-nowrap text-primary-foreground group-hover:block">
                {label}: {format(value)}
              </span>
            </span>
          ))}
        </div>
      </div>
      <div
        aria-hidden="true"
        className="mt-3 flex justify-between gap-4 pl-8 text-xs text-muted-foreground"
      >
        <span>{data[0]?.label}</span>
        {data.length > 1 && <span>{data.at(-1)?.label}</span>}
      </div>
      <ul className="sr-only">
        {data.map(({ label, value }, index) => (
          <li key={index}>
            {label}: {format(value)}
          </li>
        ))}
      </ul>
    </Figure>
  );
}

function joinLast(data: Slice[]): Slice[] {
  if (data.length <= MAX_SLICES) return data;
  const kept = MAX_SLICES - 1;
  const rest = data.slice(kept).reduce((sum, { value }) => sum + value, 0);
  return [...data.slice(0, kept), { label: 'Other', value: rest }];
}

/**
 * Gives each slice without a color the one of its position, so that it keeps
 * it when another slice changes. If that slice took it, it gets a spare one.
 */
function withColors(slices: Slice[]) {
  const chosen = slices.map(({ color }) =>
    color && Object.hasOwn(COLOR_CLASSES, color) ? color : null
  );
  const isFree = (color: SliceColor) => !chosen.includes(color);
  const spare = SLICE_COLORS.slice(slices.length).filter(isFree);
  return slices.map((slice, index) => {
    const own = SLICE_COLORS[index];
    const fallback = isFree(own) ? own : (spare.shift() ?? 'gray');
    return { ...slice, color: chosen[index] ?? fallback };
  });
}

export function PieChart({ title, data }: PieChartProps) {
  const slices = withColors(
    joinLast(data.map((each) => ({ ...each, value: Math.max(0, each.value) })))
  );
  const total = slices.reduce((sum, { value }) => sum + value, 0);
  const share = (value: number) => (total ? (value / total) * 100 : 0);

  return (
    <Figure title={title} empty={total === 0}>
      <div className="flex flex-wrap items-center gap-6">
        {/* pathLength makes each circle 100 long, so a dash is a percentage. */}
        <svg
          viewBox="0 0 32 32"
          aria-hidden="true"
          className="size-36 shrink-0 -rotate-90"
        >
          {slices.map(({ value, color }, index) => {
            const start = slices
              .slice(0, index)
              .reduce((sum, slice) => sum + share(slice.value), 0);
            // The gap keeps neighbours apart. A single slice needs none.
            const gap = share(value) === 100 ? 0 : 0.8;
            const length = Math.max(0, share(value) - gap);
            return (
              <circle
                key={index}
                r={15.9155 / 2}
                cx={16}
                cy={16}
                pathLength={100}
                fill="none"
                stroke="currentColor"
                strokeWidth={15.9155}
                strokeDasharray={`${length} ${100 - length}`}
                strokeDashoffset={-start}
                className={COLOR_CLASSES[color]}
              />
            );
          })}
        </svg>
        <ul className="grid min-w-40 flex-1 gap-2">
          {slices.map(({ label, value, color }, index) => (
            <li key={index} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`size-2.5 shrink-0 rounded-xs bg-current ${COLOR_CLASSES[color]}`}
              />
              <span className="text-muted-foreground">{label}</span>
              <span className="ml-auto tabular-nums">
                {format(value)} ({Math.round(share(value))}%)
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Figure>
  );
}
