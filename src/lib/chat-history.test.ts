import { describe, expect, it } from 'vitest';
import { settle } from './chat-history';

const reply = (parts: { type: string; [key: string]: unknown }[]) => ({
  role: 'assistant',
  parts,
});
const text = { type: 'text', text: 'Hi' };
const thinking = { type: 'reasoning', text: 'Hmm' };
const call = { type: 'tool-save_note', toolCallId: '1' };

describe('settle', () => {
  it('leaves questions and finished replies as they are', () => {
    const messages = [
      { role: 'user', parts: [text] },
      reply([thinking, { ...call, state: 'output-available' }, text]),
    ];
    expect(settle(messages)).toEqual(messages);
  });

  it.each(['input-available', 'approval-responded'])(
    'says that a call left in %s may have run',
    (state) => {
      const [message] = settle([reply([thinking, { ...call, state }])]);
      expect(message.parts).toEqual([
        thinking,
        {
          ...call,
          state: 'output-error',
          errorText: expect.stringContaining('may or may not have finished'),
        },
      ]);
    }
  );

  it('drops a call without its input, and the reasoning before it', () => {
    const partial = { ...call, state: 'input-streaming' };
    expect(
      settle([reply([text, { type: 'step-start' }, thinking, partial])])
    ).toEqual([reply([text])]);
    expect(settle([reply([thinking, partial])])).toEqual([]);
  });

  it('tells the model that a limit cut its reply off', () => {
    const [message] = settle([
      { ...reply([text]), metadata: { finishReason: 'length' } },
    ]);
    expect(message.parts?.at(-1)?.text).toContain('cut off');
  });
});
