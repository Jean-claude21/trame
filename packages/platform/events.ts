/**
 * Typed in-process events: features publish facts (`spec.validated`) and others react, without
 * importing each other. Nothing polls: handlers run when an event is published.
 *
 * Handlers run one after the other, in subscription order. A failing handler does not stop the
 * others; its error goes to `onError`.
 */
export type EventMap = Record<string, unknown>;
type Handler<T> = (payload: T) => void | Promise<void>;

export interface EventBus<E extends EventMap> {
  on<K extends keyof E & string>(name: K, handler: Handler<E[K]>): () => void;
  publish<K extends keyof E & string>(name: K, payload: E[K]): Promise<void>;
}

export function createEventBus<E extends EventMap>(
  onError: (name: string, error: unknown) => void = () => {},
): EventBus<E> {
  const handlers = new Map<string, Set<Handler<never>>>();
  return {
    on(name, handler) {
      const set = handlers.get(name) ?? new Set();
      set.add(handler as Handler<never>);
      handlers.set(name, set);
      return () => set.delete(handler as Handler<never>);
    },
    async publish(name, payload) {
      for (const handler of [...(handlers.get(name) ?? [])]) {
        try {
          await (handler as Handler<typeof payload>)(payload);
        } catch (error) {
          onError(name, error);
        }
      }
    },
  };
}
