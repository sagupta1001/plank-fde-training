import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { catalog } from './catalog';

const element = (
  type: string,
  props: Record<string, unknown>,
  rest: Record<string, unknown> = {}
) => ({ type, props, children: [], ...rest });

const isValid = (root: ReturnType<typeof element>) =>
  catalog.validate({ root: 'root', elements: { root } }).success;

describe('catalog', () => {
  it('has at least 15 components', () => {
    expect(catalog.componentNames.length).toBeGreaterThanOrEqual(15);
  });

  it.each([
    'Page',
    'Grid',
    'Card',
    'Metric',
    'Table',
    'BarChart',
    'LineChart',
    'PieChart',
    'Timeline',
    'Tabs',
    'Form',
    'Button',
  ])('names %s in the prompt, with its props', (name) => {
    expect(catalog.prompt()).toMatch(
      new RegExp(`^- ${name}: \\{ .+ \\} - `, 'm')
    );
  });

  it('names submit_request in the prompt, with its params', () => {
    const line = catalog
      .prompt()
      .split('\n')
      .find((each) => each.startsWith('- submit_request: '));
    for (const param of ['title', 'details', 'team', 'priority']) {
      expect(line).toContain(`${param}: string`);
    }
  });

  it('shows the choice of grid columns in the prompt', () => {
    expect(catalog.prompt()).toContain('- Grid: { columns: 2 | 3 | 4 }');
  });

  it('names the colors of a slice in the prompt', () => {
    expect(catalog.prompt()).toMatch(/^- PieChart: .*color\?: "blue" \| /m);
  });

  it('has no optional props, so the model sends every one', () => {
    for (const [name, { props }] of Object.entries(catalog.data.components)) {
      const { properties, required } = z.toJSONSchema(props);
      expect(required, name).toEqual(Object.keys(properties ?? {}));
    }
  });

  it.each(['$1,240', 17])('accepts %s as the value of a metric', (value) => {
    expect(
      isValid(element('Metric', { label: 'Cost', value, detail: null }))
    ).toBe(true);
  });

  it.each([
    ['a grid of 5 columns', element('Grid', { columns: 5 })],
    ['an unknown tone', element('Badge', { label: 'New', tone: 'pink' })],
    ['a missing prop', element('Metric', { label: 'Cost', value: 1 })],
    ['an unknown component', element('Script', { src: 'x.js' })],
    [
      'an unknown action',
      element(
        'Button',
        { label: 'Delete', variant: 'primary' },
        { on: { press: { action: 'delete_request' } } }
      ),
    ],
  ])('refuses %s', (_, root) => {
    expect(isValid(root)).toBe(false);
  });

  it('accepts a form bound to state that files a request', () => {
    const result = catalog.validate({
      root: 'form',
      state: { form: { title: '' } },
      elements: {
        form: {
          ...element('Form', { title: 'New request', description: null }),
          children: ['title', 'send'],
        },
        title: element('Input', {
          label: 'Title',
          type: 'text',
          placeholder: null,
          value: { $bindState: '/form/title' },
        }),
        send: element(
          'Button',
          { label: 'Send', variant: 'primary' },
          {
            on: {
              press: {
                action: 'submit_request',
                params: { title: { $state: '/form/title' } },
              },
            },
          }
        ),
      },
    });
    expect(result.error).toBeUndefined();
    expect(result.success).toBe(true);
  });
});
