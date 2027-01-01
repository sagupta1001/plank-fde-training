import { defineCatalog } from '@json-render/core';
import { schema } from '@json-render/react/schema';
import { z } from 'zod';
import {
  CreateRequestInputSchema,
  PRIORITY_LABELS,
  TEAMS,
} from './request-model';

// The components a generated page can use. The model reads the names, props and
// descriptions through `catalog.prompt()`, and the registry must draw each one.
//
// Props are nullable, never optional, so that the model sends every prop.
// The prompt shows only a prop's type, so a limit such as a range must also be
// in the description, and a choice of numbers must be a union of literals.

const Tone = z.enum(['neutral', 'info', 'success', 'warning', 'danger']);

const TONE_GUIDE =
  'Tones: neutral for plain facts, info for notes, success for done or healthy, warning for needs attention, danger for failed or urgent.';

const ChartPoint = z.object({ label: z.string(), value: z.number() });

/** The colors a slice can take. Without a choice, they are used in this order. */
export const SLICE_COLORS = [
  'blue',
  'orange',
  'teal',
  'yellow',
  'pink',
  'green',
  'purple',
  'red',
  'gray',
] as const;

export type SliceColor = (typeof SLICE_COLORS)[number];

const Option = z.object({ value: z.string(), label: z.string() });

const priorities = Object.entries(PRIORITY_LABELS)
  .map(([value, label]) => `"${value}" (shown as ${label})`)
  .join(', ');

export const catalog = defineCatalog(schema, {
  components: {
    // The prompt builds its examples from the first two components: the first as
    // a container and the second as its child. Keep Card and Text in front.
    Card: {
      props: z.object({
        title: z.string().nullable(),
        description: z.string().nullable(),
      }),
      slots: ['default'],
      description:
        'A bordered box for one topic, such as a chart, a table or a few related facts. Do not put a Card or a Form inside a Card: they draw their own box.',
      example: { title: 'Open requests', description: null },
    },
    Text: {
      props: z.object({
        text: z.string(),
        tone: z.enum(['default', 'muted']).nullable(),
      }),
      description:
        'A short paragraph of plain text, without Markdown. Use it to explain or sum up, and the muted tone for side notes.',
      example: { text: 'Finance has the most open requests.', tone: null },
    },

    // Layout
    Page: {
      props: z.object({
        title: z.string(),
        description: z.string().nullable(),
      }),
      slots: ['default'],
      // The prompt marks a nullable prop with "?", which reads as optional.
      description:
        'The whole page, with its main title. Always use exactly one, as the root element. In every component, send every prop: a prop marked "?" takes null when there is nothing to put in it.',
    },
    Stack: {
      props: z.object({
        direction: z.enum(['vertical', 'horizontal']),
        gap: z.enum(['small', 'medium', 'large']).nullable(),
      }),
      slots: ['default'],
      description:
        'Puts its children one after another. Use vertical for the sections of a page, and horizontal for small items in a row, such as badges or buttons.',
    },
    Grid: {
      props: z.object({
        columns: z.union([z.literal(2), z.literal(3), z.literal(4)]),
      }),
      slots: ['default'],
      description:
        'Equal columns, for items to compare side by side. Use 3 or 4 columns for metrics, and 2 for charts and cards.',
    },

    // Text
    Heading: {
      props: z.object({
        text: z.string(),
        level: z.union([z.literal(2), z.literal(3)]),
      }),
      description:
        'The title of a section: level 2 for a section, level 3 for a part of one. Page and Card have their own titles, so do not repeat those.',
    },

    // Numbers and labels
    Metric: {
      props: z.object({
        label: z.string(),
        value: z.union([z.string(), z.number()]),
        detail: z.string().nullable(),
      }),
      description:
        'One key number, such as 17 or "$1,240". Use a few in a Grid at the top of a dashboard. The detail is a short note under the number, such as the period it covers.',
    },
    Progress: {
      props: z.object({
        label: z.string(),
        value: z.number().min(0).max(100),
      }),
      description:
        'A bar for how much of one whole is done. The value is a percentage from 0 to 100. To compare several amounts, use BarChart.',
    },
    Badge: {
      props: z.object({ label: z.string(), tone: Tone }),
      description: `A small label of one or two words, such as a status or a priority. ${TONE_GUIDE}`,
    },
    Alert: {
      props: z.object({
        title: z.string(),
        message: z.string().nullable(),
        tone: Tone,
      }),
      description: `A box for something the reader must notice, such as a problem or the result of an action. Use it rarely. ${TONE_GUIDE}`,
    },

    // Data
    Table: {
      props: z.object({
        columns: z.array(z.object({ key: z.string(), label: z.string() })),
        rows: z.array(
          z.record(z.string(), z.union([z.string(), z.number()]).nullable())
        ),
      }),
      description:
        'Records with several fields each, such as a list of requests. Each row is an object with a value for every column key. Use it when exact values matter more than the shape of the data.',
    },
    BarChart: {
      props: z.object({
        title: z.string().nullable(),
        data: z.array(ChartPoint),
      }),
      description:
        'Compares amounts between categories, such as requests by team. This is the default chart when the data is not over time.',
    },
    LineChart: {
      props: z.object({
        title: z.string().nullable(),
        data: z.array(ChartPoint),
      }),
      description:
        'Shows how one amount changes over time. Give at least 3 points, oldest first, with the date or period as the label.',
    },
    PieChart: {
      props: z.object({
        title: z.string().nullable(),
        data: z.array(
          ChartPoint.extend({
            value: z.number().min(0),
            color: z.enum(SLICE_COLORS).nullable(),
          })
        ),
      }),
      description:
        'Shows the shares of one whole, with 2 to 5 slices. Values are amounts of 0 or more, not percentages. For more categories, use BarChart. Leave each color null, which gives every slice its own, unless the user asks for a color. To change one, set the color of that slice and keep the rest.',
    },
    Timeline: {
      props: z.object({
        items: z.array(
          z.object({
            title: z.string(),
            date: z.string().nullable(),
            description: z.string().nullable(),
          })
        ),
      }),
      description:
        'Events in the order they happened, such as a history or a plan. Write each date the way a person reads it, such as "3 March".',
    },

    // Controls. The page keeps their values in its state.
    Tabs: {
      props: z.object({
        tabs: z.array(Option),
        value: z.string().nullable(),
      }),
      description:
        'A row of tabs that switches between views of the same subject. It has no children: bind value with $bindState, set the first tab in state, and give each view a visible condition on that same path.',
    },
    Form: {
      props: z.object({
        title: z.string().nullable(),
        description: z.string().nullable(),
      }),
      slots: ['default'],
      description:
        'Groups the fields that are sent together, in its own box. Put the fields inside it, then one Button that runs the action.',
    },
    Input: {
      props: z.object({
        label: z.string(),
        type: z.enum(['text', 'email', 'number', 'date']),
        placeholder: z.string().nullable(),
        value: z.string().nullable(),
      }),
      description:
        'A field for one short answer, such as a title. Bind value with $bindState. The value is always a string, also for a number or a date.',
    },
    Textarea: {
      props: z.object({
        label: z.string(),
        placeholder: z.string().nullable(),
        value: z.string().nullable(),
      }),
      description:
        'A field for an answer of several sentences, such as the details of a request. Bind value with $bindState.',
    },
    Select: {
      props: z.object({
        label: z.string(),
        options: z.array(Option),
        value: z.string().nullable(),
      }),
      description:
        'A field to choose one of a fixed list of options, such as a team. Bind value with $bindState, and set the first choice in state.',
    },
    Checkbox: {
      props: z.object({
        label: z.string(),
        checked: z.boolean().nullable(),
      }),
      description:
        'A yes or no answer, also to show more fields when it is ticked. Bind checked with $bindState.',
    },
    Button: {
      props: z.object({
        label: z.string(),
        variant: z.enum(['primary', 'secondary']),
      }),
      events: ['press'],
      description:
        'Runs an action when pressed, set in on.press. Use primary for the main action, once per form, and secondary for the rest. Never add a button that has no action.',
    },
  },
  actions: {
    submit_request: {
      params: CreateRequestInputSchema,
      // The prompt leaves out an action's params, so they are spelled out here.
      description: `File a work request with the company. Use it on the Button of a request form. Params: { title: string, details: string, team: string, priority: string }, each read from the form with $state. Title and details are required, and a form can ask for more: add each extra field as one more param, named by its label, such as "Contact email": { "$state": "/form/email" }. Extra params are added to the details, so never join fields with $template. The Form shows the outcome itself, so do not add an Alert for it. Team is one of ${TEAMS.map((team) => `"${team}"`).join(', ')}. Priority is one of ${priorities}.`,
    },
  },
});
