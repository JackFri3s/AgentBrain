import type { StreamEvent } from "../schemas/api.ts";

type Listener = (event: StreamEvent) => void;

/** Fans runtime events out to every connected device. */
export class EventHub {
  private readonly listeners = new Set<Listener>();

  publish = (event: StreamEvent): void => {
    for (const listener of this.listeners) listener(event);
  };

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
