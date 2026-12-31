import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Spec } from '@json-render/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalog } from '@/lib/catalog';
import { GeneratedUI, registry } from './generated-ui';

const element = (
  type: string,
  props: Record<string, unknown>,
  rest: Partial<Spec['elements'][string]> = {}
) => ({ type, props, children: [], ...rest });

/** A page with these elements in it. */
const page = (
  elements: Spec['elements'],
  state?: Record<string, unknown>
): Spec => ({
  root: 'page',
  elements: {
    page: element(
      'Page',
      { title: 'Requests', description: null },
      { children: Object.keys(elements) }
    ),
    ...elements,
  },
  state,
});

const table = element('Table', {
  columns: [{ key: 'title', label: 'Title' }],
  rows: { $state: '/rows' },
});

const titleField = element('Input', {
  label: 'Title',
  type: 'text',
  placeholder: null,
  value: { $bindState: '/form/title' },
});

const figure = (title: string) => screen.getByText(title).closest('figure');

afterEach(() => vi.unstubAllGlobals());

describe('registry', () => {
  it('draws every component of the catalog', () => {
    expect(Object.keys(registry).sort()).toEqual(
      [...catalog.componentNames].sort()
    );
  });
});

describe('GeneratedUI', () => {
  it('draws numbers, charts and a table', () => {
    const data = [
      { label: 'Open', value: 3 },
      { label: 'Done', value: 1 },
    ];
    render(
      <GeneratedUI
        spec={page({
          metric: element('Metric', {
            label: 'Cost',
            value: '$1,240',
            detail: null,
          }),
          bar: element('BarChart', { title: 'By status', data }),
          line: element('LineChart', { title: 'By day', data }),
          pie: element('PieChart', { title: 'Shares', data }),
          table: element('Table', {
            columns: [{ key: 'title', label: 'Title' }],
            rows: [{ title: 'New laptop' }],
          }),
        })}
      />
    );
    expect(screen.getByRole('heading', { name: 'Requests' })).toBeVisible();
    expect(screen.getByText('$1,240')).toBeVisible();
    expect(figure('By status')).toHaveTextContent('Open3Done1');
    expect(figure('By day')).toBeVisible();
    expect(figure('Shares')).toHaveTextContent('3 (75%)');
    expect(screen.getByRole('cell', { name: 'New laptop' })).toBeVisible();
  });

  it.each([
    ['Table', { columns: null, rows: null }],
    ['BarChart', { title: null, data: null }],
    ['LineChart', { title: null, data: null }],
    ['PieChart', { title: null, data: null }],
    ['Timeline', { items: null }],
    ['Tabs', { tabs: null, value: null }],
    ['Select', { label: 'Team', options: null, value: null }],
  ])('draws a %s whose list has not arrived', (type, props) => {
    const { container } = render(
      <GeneratedUI spec={page({ item: element(type, props) })} />
    );
    // An element that throws leaves nothing next to the page's title.
    expect(container.querySelector('section')?.childElementCount).toBe(2);
  });

  it('shows state that arrives after the element, also added in place', () => {
    const { rerender } = render(<GeneratedUI spec={page({ table })} />);
    expect(screen.queryByRole('cell')).toBeNull();

    const rows = [{ title: 'New laptop' }];
    const spec = page({ table }, { rows });
    rerender(<GeneratedUI spec={spec} />);
    expect(screen.getAllByRole('cell')).toHaveLength(1);

    rows.push({ title: 'Guest wifi' });
    rerender(<GeneratedUI spec={{ ...spec }} />);
    expect(screen.getAllByRole('cell')).toHaveLength(2);
  });

  it('keeps what the user typed when other state arrives', () => {
    const { rerender } = render(
      <GeneratedUI spec={page({ titleField }, { form: { title: '' } })} />
    );
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'New laptop' },
    });
    rerender(
      <GeneratedUI
        spec={page({ titleField }, { form: { title: '', team: 'finance' } })}
      />
    );
    expect(screen.getByLabelText('Title')).toHaveValue('New laptop');
  });

  it('reads state whose key has a slash in it', () => {
    render(
      <GeneratedUI
        spec={page(
          {
            metric: element('Metric', {
              label: 'Ops/IT',
              value: { $state: '/Ops~1IT' },
              detail: null,
            }),
          },
          { 'Ops/IT': 42 }
        )}
      />
    );
    expect(screen.getByText('42')).toBeVisible();
  });

  it('switches the views that depend on the open tab', () => {
    const view = (text: string, tab: string) =>
      element(
        'Text',
        { text, tone: null },
        { visible: { $state: '/tab', eq: tab } }
      );
    render(
      <GeneratedUI
        spec={page(
          {
            tabs: element('Tabs', {
              tabs: [
                { value: 'a', label: 'First' },
                { value: 'b', label: 'Second' },
              ],
              value: { $bindState: '/tab' },
            }),
            a: view('View A', 'a'),
            b: view('View B', 'b'),
          },
          { tab: 'a' }
        )}
      />
    );
    expect(screen.getByText('View A')).toBeVisible();
    expect(screen.queryByText('View B')).toBeNull();

    act(() => screen.getByRole('tab', { name: 'Second' }).click());
    expect(screen.queryByText('View A')).toBeNull();
    expect(screen.getByText('View B')).toBeVisible();
  });

  describe('submit_request', () => {
    const form = {
      root: 'form',
      state: { form: { title: '', details: 'Net 30' } },
      elements: {
        form: element(
          'Form',
          { title: 'New vendor', description: null },
          { children: ['titleField', 'send'] }
        ),
        titleField,
        send: element(
          'Button',
          { label: 'Send', variant: 'primary' },
          {
            on: {
              press: {
                action: 'submit_request',
                params: {
                  title: { $state: '/form/title' },
                  details: { $state: '/form/details' },
                },
              },
            },
          }
        ),
      },
    };
    const press = () =>
      act(async () => screen.getByRole('button', { name: 'Send' }).click());

    it('files the typed values once, and links to the request', async () => {
      const id = '3f0e8a52-6c1d-4b7e-9a34-5d2f1c8b7e60';
      let answer!: (response: Response) => void;
      const fetch = vi.fn(
        () => new Promise<Response>((resolve) => (answer = resolve))
      );
      vi.stubGlobal('fetch', fetch);
      render(<GeneratedUI spec={form} />);
      fireEvent.change(screen.getByLabelText('Title'), {
        target: { value: 'Onboard Northwind' },
      });

      await press();
      await press();
      expect(screen.getByRole('status')).toHaveTextContent('Filing');
      expect(fetch).toHaveBeenCalledTimes(1);

      const request = {
        id,
        title: 'Onboard Northwind',
        details: 'Net 30',
        team: 'General',
        priority: 'Medium',
        status: 'Open',
        createdAt: '2026-12-31T00:00:00.000Z',
      };
      await act(async () => answer(Response.json({ request })));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Request filed'
      );
      expect(
        screen.getByRole('link', { name: 'Onboard Northwind' })
      ).toHaveAttribute('href', `/requests/${id}`);
    });

    it('files again only when a value has changed', async () => {
      const fetch = vi.fn(async () =>
        Response.json({
          request: {
            id: '3f0e8a52-6c1d-4b7e-9a34-5d2f1c8b7e60',
            title: 'Vendor',
            details: 'Net 30',
          },
        })
      );
      vi.stubGlobal('fetch', fetch);
      const { rerender } = render(<GeneratedUI spec={form} />);
      const enter = (value: string) =>
        fireEvent.change(screen.getByLabelText('Title'), { target: { value } });

      enter('Vendor');
      await press();
      await screen.findByText('Request filed');
      await press();
      expect(fetch).toHaveBeenCalledTimes(1);
      enter('Vendor 2');
      await press();
      expect(fetch).toHaveBeenCalledTimes(2);

      rerender(<GeneratedUI spec={form} streaming />);
      expect(screen.queryByText('Request filed')).toBeNull();
    });

    it('never files a request without a press', async () => {
      const fetch = vi.fn(async () => Response.json({}));
      vi.stubGlobal('fetch', fetch);
      const submit = {
        action: 'submit_request',
        params: { title: 'Planted', details: 'x' },
      };
      const watching = {
        ...form,
        elements: {
          ...form.elements,
          form: {
            ...form.elements.form,
            watch: { '/form/title': submit, '/submission': submit },
          },
        },
      };
      render(<GeneratedUI spec={watching} />);
      await act(async () =>
        fireEvent.change(screen.getByLabelText('Title'), {
          target: { value: 'Typed' },
        })
      );
      expect(screen.getByLabelText('Title')).toHaveValue('Typed');
      expect(fetch).not.toHaveBeenCalled();
    });

    it('says what is missing', async () => {
      render(<GeneratedUI spec={form} />);
      await press();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Title is required'
      );
    });
  });
});
