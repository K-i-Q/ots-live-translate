import type {
  RealtimeClientEventMap,
  RealtimeClientEventName,
  RealtimeClientListener,
} from "./types";

export class RealtimeEventEmitter {
  private readonly listeners = new Map<RealtimeClientEventName, Set<RealtimeClientListener<any>>>();

  on<TEvent extends RealtimeClientEventName>(
    event: TEvent,
    listener: RealtimeClientListener<TEvent>,
  ): () => void {
    const listeners = this.listeners.get(event) ?? new Set();
    listeners.add(listener);
    this.listeners.set(event, listeners);

    return () => this.off(event, listener);
  }

  off<TEvent extends RealtimeClientEventName>(
    event: TEvent,
    listener: RealtimeClientListener<TEvent>,
  ): void {
    this.listeners.get(event)?.delete(listener);
  }

  protected emit<TEvent extends RealtimeClientEventName>(
    event: TEvent,
    payload: RealtimeClientEventMap[TEvent],
  ): void {
    this.listeners.get(event)?.forEach((listener) => {
      listener(payload);
    });
  }
}
