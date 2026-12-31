import { afterAll, expect, it } from 'vitest';
import { closeDatabase } from '@/lib/db';
import { createRequest } from '@/lib/requests';
import { POST } from './route';

afterAll(closeDatabase);

it('streams a dashboard of the live requests from the small model', async () => {
  const title = 'Replace the label printer in the Leeds office';
  await createRequest({ title, details: 'It jams.', team: 'operations' });

  const response = await POST(
    new Request('http://localhost/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt:
          'An operations dashboard: the requests by status, and the latest requests.',
      }),
    })
  );
  expect(response.status).toBe(200);

  const text = await response.text();
  console.log(text);
  const patches = text
    .trim()
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
  expect(patches[0]).toMatchObject({ op: 'add', path: '/root' });
  expect(patches.at(-1)).toEqual({ __meta: 'usage' });
  expect(text).toMatch(/"type":\s*"(BarChart|LineChart|PieChart|Table)"/);
  expect(text).toContain(title);
});
