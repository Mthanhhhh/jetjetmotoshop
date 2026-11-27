import { api } from "../../api/client";
import { anonymousId, sessionId, trackingConsent } from "./identity";
export type ClientEvent =
  | "PAGE_VIEW"
  | "PRODUCT_VIEW"
  | "PRODUCT_DWELL"
  | "SEARCH"
  | "FILTER"
  | "RECO_IMPRESSION"
  | "RECO_CLICK";
interface Payload {
  colorCode?: string;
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
let pending: Promise<void> | null = null;
let epoch = 0;
const views = new Map<string, number>();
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
  views.clear();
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
  pending = api
    .post("/track/events", { events: batch.map((x) => x.event) })
    .then(() => {})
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
      pending = null;
    });
  return pending;
}
export function flushTrackingBeacon() {
  if (!trackingConsent()) {
    clearTracking();
    return;
  }
  let remaining = 60000;
  while (queue.length && remaining > 0) {
    const batch = queue.slice(0, 50);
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
      queue.splice(0, batch.length);
      remaining -= size;
    } catch {
      break;
    }
  }
}
export function startTracking() {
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
  window.addEventListener("motoshop:consent", consent);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", hidden);
    window.removeEventListener("pagehide", beacon);
    window.removeEventListener("motoshop:consent", consent);
  };
}
