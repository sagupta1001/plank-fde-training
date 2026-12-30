import type { Completion, Message, Model, Provider, Usage } from './providers';

export type Turn = { model: Model; usage: Usage };

export type Cost = Usage & {
  dollars: number;
  /** Ids of the models used that have no price, so `dollars` leaves them out. */
  unpriced: string[];
};

export type SessionSettings = Pick<
  Completion,
  'maxTokens' | 'effort' | 'temperature'
>;

/** One conversation, which can move between models. */
export class Session {
  provider: Provider;
  model: Model;
  system: string;
  readonly messages: Message[] = [];
  readonly turns: Turn[] = [];
  private readonly settings: SessionSettings;

  constructor(options: {
    provider: Provider;
    model?: string;
    system: string;
    settings: SessionSettings;
  }) {
    this.provider = options.provider;
    this.model = findModel(options.provider, options.model);
    this.system = options.system;
    this.settings = options.settings;
  }

  /**
   * Streams one reply. Both messages are kept only once it is complete, so a
   * turn that fails can be sent again.
   */
  async send(text: string, onText: (text: string) => void): Promise<void> {
    // Held here in case the model is switched while the reply streams.
    const { model } = this;
    const question: Message = { role: 'user', content: text };
    let reply = '';

    const usage = await this.provider.stream(
      {
        ...this.settings,
        model: model.id,
        system: this.system,
        messages: [...this.messages, question],
      },
      (piece) => {
        reply += piece;
        onText(piece);
      }
    );
    this.turns.push({ model, usage });

    // The tokens were billed, but the APIs reject a history with an empty
    // message, so keeping it would break every later turn.
    if (!reply.trim()) {
      throw new Error('The reply was empty. A higher token limit may help.');
    }
    this.messages.push(question, { role: 'assistant', content: reply });
  }

  /** Switches model and keeps the history. An unlisted model has no price. */
  use(provider: Provider, model?: string): void {
    this.provider = provider;
    this.model = findModel(provider, model);
  }

  /** Adds up every turn, each at the price of the model that answered it. */
  cost(): Cost {
    const cost: Cost = {
      inputTokens: 0,
      outputTokens: 0,
      dollars: 0,
      unpriced: [],
    };
    for (const { model, usage } of this.turns) {
      cost.inputTokens += usage.inputTokens;
      cost.outputTokens += usage.outputTokens;
      if (model.price) {
        cost.dollars +=
          (usage.inputTokens * model.price.input +
            usage.outputTokens * model.price.output) /
          1_000_000;
      } else if (!cost.unpriced.includes(model.id)) {
        cost.unpriced.push(model.id);
      }
    }
    return cost;
  }
}

function findModel(provider: Provider, id?: string): Model {
  if (!id) return provider.models[0];
  return provider.models.find((model) => model.id === id) ?? { id };
}
