// Live seat changes, sent to every open page with Server-Sent Events.
// Kept in memory, so it covers one server; several servers would need Redis pub/sub.
const listeners = new Map<string, Set<(message: string) => void>>();

export function subscribe(eventId: string, send: (message: string) => void) {
  const set = listeners.get(eventId) || new Set();
  listeners.set(eventId, set.add(send));
  return () => {
    set.delete(send);
    if (!set.size) listeners.delete(eventId);
  };
}

export function publish(eventId: string, section: string, seats: string[], state: "taken" | "free") {
  const message = `data: ${JSON.stringify({ section, seats, state })}\n\n`;
  for (const send of listeners.get(eventId) || []) send(message);
}
