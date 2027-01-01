import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PieChart, type Slice } from './charts';

/** The class that colors each slice, which its legend must share. */
function colors(data: Slice[]) {
  const { container } = render(<PieChart data={data} />);
  const slices = [...container.querySelectorAll('circle')].map(
    (circle) => circle.getAttribute('class') ?? ''
  );
  const legend = [...container.querySelectorAll('li > span:first-child')];
  slices.forEach((slice, index) => expect(legend[index]).toHaveClass(slice));
  return slices;
}

const BLUE = 'text-[#257de0]';
const ORANGE = 'text-[#f47230]';
const GREEN = 'text-[#008a17]';

describe('PieChart', () => {
  it('gives every slice its own color', () => {
    const [open, done] = colors([
      { label: 'Open', value: 3 },
      { label: 'Done', value: 1, color: null },
    ]);
    expect(open).toContain(BLUE);
    expect(done).toContain(ORANGE);
  });

  it('keeps the color of a slice when another one changes', () => {
    const [open, done] = colors([
      { label: 'Open', value: 3, color: 'green' },
      { label: 'Done', value: 1 },
    ]);
    expect(open).toContain(GREEN);
    expect(done).toContain(ORANGE);
  });

  it('gives a chosen color to no other slice', () => {
    const [open, done] = colors([
      { label: 'Open', value: 3 },
      { label: 'Done', value: 1, color: 'blue' },
    ]);
    expect(open).not.toContain(BLUE);
    expect(open).not.toBe(done);
    expect(done).toContain(BLUE);
  });

  it('ignores a color it does not know', () => {
    const color = 'constructor' as Slice['color'];
    const [open, done] = colors([
      { label: 'Open', value: 3, color },
      { label: 'Done', value: 1, color: 'green' },
    ]);
    expect(open).toContain(BLUE);
    expect(done).toContain(GREEN);
  });

  it('joins the slices after the fourth', () => {
    render(
      <PieChart
        data={[1, 2, 3, 4, 5, 6].map((value) => ({
          label: `L${value}`,
          value,
        }))}
      />
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByText('Other').parentElement).toHaveTextContent('11');
  });
});
