import type {
  Completion,
  Message,
  Model,
  Outcome,
  Provider,
  StreamEvents,
  Usage,
} from './providers';

/** One request to a model. A turn makes several when it calls tools. */
export type ModelCall = { model: Model; usage: Usage };

export type Cost = Usage & {
  dollars: number;
  /** Ids of the models used that have no price, so `dollars` leaves them out. */
  unpriced: string[];
};

export type SessionSettings = Pick<
  Completion,
  'maxTokens' | 'effort' | 'temperature' | 'tools'
>;

/** Ends a reply in the history that a limit cut off. */
export const CUT_OFF =
  '[This reply was cut off here. Nothing after it was done.]';

/** One conversation, which can move between models. */
export class Session {
  provider: Provider;
  model: Model;
  system: string;
  readonly messages: Message[] = [];
  readonly calls: ModelCall[] = [];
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
   * Streams one reply, and keeps the turn once it is complete. A turn that fails
   * leaves nothing behind, so it can be sent again, unless a tool already ran.
   * Then the question and the calls stay, so the model knows what it has done.
   */
  async send(text: string, events: StreamEvents): Promise<Outcome> {
    // Held here in case the model is switched while the reply streams.
    const { model } = this;
    const turn: Message[] = [{ role: 'user', content: text }];
    let reply = '';
    const keepReply = () => {
      // The APIs reject a history with an empty message.
      if (reply.trim()) turn.push({ role: 'assistant', content: reply });
      reply = '';
    };

    try {
      const outcome = await this.provider.stream(
        {
          ...this.settings,
          model: model.id,
          system: this.system,
          messages: [...this.messages, ...turn],
        },
        {
          text: (delta) => {
            reply += delta;
            events.text(delta);
          },
          tool: (call) => {
            keepReply();
            turn.push({ role: 'tool', call });
            events.tool(call);
          },
          usage: (usage) => {
            // Counted at once, because a turn that then fails was billed too.
            this.record(model, usage);
            events.usage(usage);
          },
        }
      );
      if (!reply.trim()) {
        throw new Error('The reply was empty. A higher token limit may help.');
      }
      // Otherwise the model could take what it announced for done.
      if (outcome.truncated) reply += `\n\n${CUT_OFF}`;
      keepReply();
      return outcome;
    } finally {
      if (turn.length > 1) this.messages.push(...turn);
    }
  }

  /** Counts the usage of a call, which can also be one made outside `send`. */
  record(model: Model, usage: Usage): void {
    this.calls.push({ model, usage });
  }

  /** Switches model and keeps the history. An unlisted model has no price. */
  use(provider: Provider, model?: string): void {
    this.provider = provider;
    this.model = findModel(provider, model);
  }

  /** Adds up every call, each at the price of the model that answered it. */
  cost(): Cost {
    const cost: Cost = {
      inputTokens: 0,
      outputTokens: 0,
      dollars: 0,
      unpriced: [],
    };
    for (const { model, usage } of this.calls) {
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
