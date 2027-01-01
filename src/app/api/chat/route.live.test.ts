import { after } from 'next/server';
import { afterAll, expect, it, vi } from 'vitest';
import { closeDatabase } from '@/lib/db';
import { listMemories } from '@/lib/memory';
import { POST } from './route';

// Both need a request that Next.js handles.
vi.mock('@/lib/visitor', () => ({ visitorId: async () => 'live' }));
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after: vi.fn(),
}));

afterAll(closeDatabase);

it('streams a calculator call from the small model', async () => {
  const response = await POST(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'live',
        messages: [
          {
            id: 'm1',
            role: 'user',
            parts: [{ type: 'text', text: 'What is 1234 * 5678?' }],
          },
        ],
      }),
    })
  );
  expect(response.status).toBe(200);

  const chunks = [
    ...(await response.text()).matchAll(/^data: (\{.*\})$/gm),
  ].map(([, json]) => JSON.parse(json));
  const call = chunks.find(({ type }) => type === 'tool-input-available');
  console.log(call);
  expect(call).toMatchObject({
    toolName: 'calculator',
    input: { expression: expect.any(String) },
  });
  expect(chunks).toContainEqual(
    expect.objectContaining({
      type: 'tool-output-available',
      toolCallId: call.toolCallId,
      output: '7006652',
    })
  );
});

it('stores a memory after a real reply', async () => {
  vi.mocked(after).mockClear();
  const response = await POST(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'live',
        messages: [
          {
            id: 'm1',
            role: 'user',
            parts: [
              {
                type: 'text',
                text: 'I am in the Finance team, and I want short answers.',
              },
            ],
          },
        ],
      }),
    })
  );
  expect(response.status).toBe(200);
  await response.text();

  expect(after).toHaveBeenCalledOnce();
  await (vi.mocked(after).mock.calls[0][0] as () => Promise<void>)();
  const memories = await listMemories('live');
  console.log(memories);
  expect(memories.length).toBeGreaterThan(0);
});
