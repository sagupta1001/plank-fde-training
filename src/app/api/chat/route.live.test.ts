import { expect, it } from 'vitest';
import { POST } from './route';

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
