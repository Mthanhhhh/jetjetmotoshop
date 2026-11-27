import { afterEach, beforeEach, it, expect, vi } from "vitest";
const hooks = vi.hoisted(() => ({
  cleanup: undefined as undefined | (() => void),
}));
vi.mock("react", () => ({
  useEffect: (effect: () => void | (() => void)) => {
    hooks.cleanup = effect() || undefined;
  },
  useRef: () => ({ current: {} }),
}));
vi.mock("../features/tracking/tracker", () => ({
  track: vi.fn(),
  trackProduct: vi.fn(),
  flushTrackingBeacon: vi.fn(),
}));
import { track, trackProduct } from "../features/tracking/tracker";
import { useTrackProductView } from "./useTrackProductView";
import { useTrackImpression } from "./useTrackImpression";
let consent = true,
  visibility = "visible",
  intersection: (
    entries: { isIntersecting: boolean; intersectionRatio: number }[],
  ) => void;
const events = new Map<string, () => void>();
beforeEach(() => {
  vi.useFakeTimers();
  consent = true;
  visibility = "visible";
  events.clear();
  vi.stubGlobal("localStorage", { getItem: () => (consent ? "yes" : "no") });
  vi.stubGlobal("window", {
    location: { pathname: "/san-pham/1" },
    addEventListener: (n: string, f: () => void) => events.set(n, f),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal("document", {
    get visibilityState() {
      return visibility;
    },
    addEventListener: (n: string, f: () => void) => events.set(n, f),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: typeof intersection) {
        intersection = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  hooks.cleanup?.();
  hooks.cleanup = undefined;
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("dwell only includes visible time and retains the original product path", () => {
  useTrackProductView(1);
  vi.advanceTimersByTime(1500);
  visibility = "hidden";
  events.get("visibilitychange")!();
  expect(trackProduct).toHaveBeenCalledWith(1, 1500, "/san-pham/1", undefined);
  vi.advanceTimersByTime(10000);
  visibility = "visible";
  events.get("visibilitychange")!();
  vi.advanceTimersByTime(1000);
  window.location.pathname = "/xe-may";
  hooks.cleanup!();
  hooks.cleanup = undefined;
  expect(trackProduct).toHaveBeenLastCalledWith(
    1,
    1000,
    "/san-pham/1",
    undefined,
  );
});
it("does not count product time before opt-in or after opt-out", () => {
  consent = false;
  useTrackProductView(2);
  vi.advanceTimersByTime(10000);
  expect(trackProduct).not.toHaveBeenCalled();
  consent = true;
  events.get("motoshop:consent")!();
  vi.advanceTimersByTime(2000);
  consent = false;
  events.get("motoshop:consent")!();
  hooks.cleanup!();
  hooks.cleanup = undefined;
  expect(trackProduct).toHaveBeenCalledTimes(1);
});
it("impression requires continuous 50 percent visibility for one second and deduplicates", () => {
  useTrackImpression(3, "reco:home", "test-turn-3");
  intersection([{ isIntersecting: true, intersectionRatio: 0.4 }]);
  vi.advanceTimersByTime(2000);
  expect(track).not.toHaveBeenCalled();
  intersection([{ isIntersecting: true, intersectionRatio: 0.5 }]);
  vi.advanceTimersByTime(900);
  intersection([{ isIntersecting: false, intersectionRatio: 0 }]);
  vi.advanceTimersByTime(1000);
  expect(track).not.toHaveBeenCalled();
  intersection([{ isIntersecting: true, intersectionRatio: 1 }]);
  vi.advanceTimersByTime(1000);
  expect(track).toHaveBeenCalledWith("RECO_IMPRESSION", {
    productId: 3,
    source: "reco:home",
  });
  intersection([{ isIntersecting: true, intersectionRatio: 1 }]);
  vi.advanceTimersByTime(2000);
  expect(track).toHaveBeenCalledTimes(1);
});
it("hidden tab and withdrawn consent prevent impressions", () => {
  useTrackImpression(4, "reco:product", "test-turn-4");
  intersection([{ isIntersecting: true, intersectionRatio: 1 }]);
  vi.advanceTimersByTime(500);
  visibility = "hidden";
  events.get("visibilitychange")!();
  vi.advanceTimersByTime(2000);
  expect(track).not.toHaveBeenCalled();
  visibility = "visible";
  consent = false;
  events.get("motoshop:consent")!();
  vi.advanceTimersByTime(2000);
  expect(track).not.toHaveBeenCalled();
});
