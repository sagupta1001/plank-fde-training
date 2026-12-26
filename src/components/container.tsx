import { cn } from '@/lib/utils';

export type ContainerProps = React.ComponentProps<'div'>;

/** Centres content in the column shared by the header and every page. */
export function Container({ className, ...props }: ContainerProps) {
  return (
    <div
      className={cn('mx-auto w-full max-w-5xl px-6', className)}
      {...props}
    />
  );
}
