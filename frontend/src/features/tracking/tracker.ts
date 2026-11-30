import { api } from "../../api/client";
import { anonymousId, sessionId, trackingConsent } from "./identity";
export type ClientEvent =
  | "GUEST_ADD_TO_CART"
  | "GUEST_REMOVE_FROM_CART"
  | "PAGE_VIEW"
  | "PRODUCT_VIEW"
  | "PRODUCT_DWELL"
  | "SEARCH"
  | "FILTER"
  | "RECO_IMPRESSION"
  | "RECO_CLICK";
interface Payload {
  colorCode?: string;
  quantity?: number;
  productId?: number;
  dwellMs?: number;
  keyword?: string;
  brandId?: number;
  categoryId?: number;
  page?: string;
  source?: "home" | "search" | "reco:home" | "reco:product" | "chat";
}
interface TrackEvent extends Payload {
  eventId: string;
  eventType: ClientEvent;
  ts: string;
  anonymousId: string;
  sessionId: string;
  page: string;
  device: string;
}
let queue: { event: TrackEvent; attempts: number }[] = [];
let inFlight: { event: TrackEvent; attempts: number }[] = [];
let pending: Promise<void> | null = null;
let epoch = 0;
const views = new Map<string, number>();
const storageKey = "motoshop.tracking.queue";
function persist() {
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify([...inFlight, ...queue].slice(-100)),
    );
  } catch {
    /* Storage can be unavailable in private mode. */
  }
}
function restore() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (!trackingConsent() || !Array.isArray(saved)) return;
    const identity = anonymousId();
    const existing = new Set(queue.map((x) => x.event.eventId));
    for (const entry of saved)
      if (
        entry?.event?.anonymousId === identity &&
        typeof entry.event.eventId === "string" &&
        Date.parse(entry.event.ts) > Date.now() - 86400000 &&
        !existing.has(entry.event.eventId) &&
        Number.isInteger(entry.attempts) &&
        entry.attempts >= 0 &&
        entry.attempts < 3
      ) {
        queue.push(entry);
        existing.add(entry.event.eventId);
      }
    queue = queue.slice(-100);
  } catch {
    /* Ignore malformed local data. */
  }
}

export function track(eventType: ClientEvent, payload: Payload = {}) {
  if (!trackingConsent()) return;
  const id = anonymousId();
  if (!id) return;
  queue.push({
    event: {
      eventId: crypto.randomUUID(),
      eventType,
      ts: new Date().toISOString(),
      anonymousId: id,
      sessionId: sessionId(),
      page: window.location.pathname.slice(0, 1000),
      device: window.innerWidth < 768 ? "mobile" : "desktop",
      ...payload,
    },
    attempts: 0,
  });
  queue = queue.slice(-100);
  persist();
  if (queue.length >= 20) void flushTracking();
}
export function trackProduct(
  productId: number,
  dwellMs?: number,
  page?: string,
  colorCode?: string,
) {
  if (!trackingConsent()) return;
  if (dwellMs === undefined) {
    const now = Date.now();
    const key = `${productId}:${colorCode || ""}`;
    if (now - (views.get(key) || 0) < 2000) return;
    views.set(key, now);
    if (views.size > 200) views.delete(views.keys().next().value!);
  }
  track(dwellMs === undefined ? "PRODUCT_VIEW" : "PRODUCT_DWELL", {
    productId,
    ...(colorCode ? { colorCode } : {}),
    ...(page ? { page } : {}),
    ...(dwellMs === undefined
      ? {}
      : { dwellMs: Math.max(0, Math.min(86400000, Math.round(dwellMs))) }),
  });
}
export function clearTracking() {
  epoch++;
  queue = [];
  inFlight = [];
  views.clear();
  try {
    localStorage.removeItem(storageKey);
  } catch {
    /* Optional storage. */
  }
}
export function flushTracking(): Promise<void> {
  if (!trackingConsent()) {
    clearTracking();
    return Promise.resolve();
  }
  if (pending) return pending;
  if (!queue.length) return Promise.resolve();
  const batch = queue.splice(0, 50),
    started = epoch;
  inFlight = batch;
  pending = api
    .post("/track/events", { events: batch.map((x) => x.event) })
    .then(() => {
      if (started === epoch) {
        inFlight = [];
        persist();
      }
    })
    .catch(() => {
      if (started === epoch && trackingConsent())
        queue = [
          ...batch
            .filter((x) => x.attempts < 2)
            .map((x) => ({ ...x, attempts: x.attempts + 1 })),
          ...queue,
        ].slice(-100);
    })
    .finally(() => {
      inFlight = [];
      persist();
      pending = null;
    });
  return pending;
}
export function flushTrackingBeacon() {
  if (!trackingConsent()) {
    clearTracking();
    return;
  }
  let remaining = 60000,
    sent = 0;
  while (queue.length > sent && remaining > 0) {
    const batch = queue.slice(sent, sent + 50);
    let text = JSON.stringify({ events: batch.map((x) => x.event) });
    while (new Blob([text]).size > remaining && batch.length > 1) {
      batch.pop();
      text = JSON.stringify({ events: batch.map((x) => x.event) });
    }
    const size = new Blob([text]).size;
    if (size > remaining) break;
    try {
      if (
        !navigator.sendBeacon(
          "/api/track/events",
          new Blob([text], { type: "application/json" }),
        )
      )
        break;
      sent += batch.length;
      // Keep the persisted copy until acknowledged after the next load. Beacon only confirms enqueueing.
      remaining -= size;
    } catch {
      break;
    }
  }
}
export function startTracking() {
  restore();
  const timer = setInterval(() => void flushTracking(), 5000);
  const beacon = flushTrackingBeacon;
  const hidden = () => {
    if (document.visibilityState === "hidden") beacon();
  };
  const consent = () => {
    if (!trackingConsent()) clearTracking();
  };
  document.addEventListener("visibilitychange", hidden);
  window.addEventListener("pagehide", beacon);
  window.addEventListener("motoshop:logout", clearTracking);
  window.addEventListener("motoshop:consent", consent);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", hidden);
    window.removeEventListener("pagehide", beacon);
    window.removeEventListener("motoshop:logout", clearTracking);
    window.removeEventListener("motoshop:consent", consent);
  };
}
