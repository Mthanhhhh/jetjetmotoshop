import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AxiosResponse } from "axios";
import { api } from "../../api/client";
import {
  clearTracking,
  flushTracking,
  startTracking,
  trackProduct,
} from "./tracker";
let consent = "no";
let cleanup: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  const storage = {
    getItem: (key: string) =>
      key === "motoshop.consent"
        ? consent
        : "8ca8fca1-46a4-4de6-aa54-00d32fd2d3a9",
    setItem: vi.fn(),
  };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("sessionStorage", storage);
  vi.stubGlobal("window", {
    location: { pathname: "/san-pham/demo" },
    innerWidth: 390,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal("document", {
    visibilityState: "visible",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  cleanup = startTracking();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  consent = "no";
});
it("không gửi sự kiện khi chưa có đồng ý", async () => {
  const send = vi
    .spyOn(api, "post")
    .mockResolvedValue({ data: {} } as AxiosResponse);
  trackProduct(1);
  await vi.advanceTimersByTimeAsync(5000);
  expect(send).not.toHaveBeenCalled();
});
it("gom view/dwell vào lô, không nhân đôi view vì StrictMode", async () => {
  consent = "yes";
  const send = vi
    .spyOn(api, "post")
    .mockResolvedValue({ data: { accepted: 2 } } as AxiosResponse);
  trackProduct(2);
  trackProduct(2);
  trackProduct(2, 1500);
  await vi.advanceTimersByTimeAsync(5000);
  expect(send).toHaveBeenCalledOnce();
  const body = send.mock.calls[0][1] as {
    events: { eventType: string; page: string; device: string }[];
  };
  expect(body.events.map((e) => e.eventType)).toEqual([
    "PRODUCT_VIEW",
    "PRODUCT_DWELL",
  ]);
  expect(
    body.events.every(
      (e) => e.page === "/san-pham/demo" && e.device === "mobile",
    ),
  ).toBe(true);
});
it("rút đồng ý trước flush thì không gửi hàng đợi", async () => {
  consent = "yes";
  const send = vi
    .spyOn(api, "post")
    .mockResolvedValue({ data: {} } as AxiosResponse);
  trackProduct(3);
  consent = "no";
  await vi.advanceTimersByTimeAsync(5000);
  expect(send).not.toHaveBeenCalled();
});

it("product view batches carry distinct selected colors", async () => {
  consent = "yes";
  const send = vi
    .spyOn(api, "post")
    .mockResolvedValue({ data: { accepted: 2 } } as AxiosResponse);
  trackProduct(1, undefined, undefined, "black");
  trackProduct(1, undefined, undefined, "red");
  await vi.advanceTimersByTimeAsync(5000);
  const payload = send.mock.calls[0]?.[1] as {
    events: { colorCode?: string }[];
  };
  expect(payload.events.map((e) => e.colorCode)).toEqual(["black", "red"]);
});

it("keeps in-flight events durable until acknowledged and clears after success", async () => {
  consent = "yes";
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) =>
      k === "motoshop.consent" ? "yes" : values.get(k) || null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
  });
  let resolve!: (value: AxiosResponse) => void;
  vi.spyOn(api, "post").mockImplementation(
    () =>
      new Promise<AxiosResponse>((r) => {
        resolve = r;
      }),
  );
  trackProduct(99);
  const flushing = flushTracking();
  trackProduct(100);
  expect(
    JSON.parse(values.get("motoshop.tracking.queue") || "[]"),
  ).toHaveLength(2);
  resolve({ data: { accepted: 1 } } as AxiosResponse);
  await flushing;
  const remaining = JSON.parse(values.get("motoshop.tracking.queue") || "[]");
  expect(remaining).toHaveLength(1);
  expect(remaining[0].event.productId).toBe(100);
  clearTracking();
  expect(values.has("motoshop.tracking.queue")).toBe(false);
});

it("restores unsent events after a page reload and reuses their event ids", async () => {
  cleanup();
  consent = "yes";
  clearTracking();
  const identity = "8ca8fca1-46a4-4de6-aa54-00d32fd2d3a9";
  const eventId = crypto.randomUUID();
  const queued = JSON.stringify([
    {
      event: {
        eventId,
        eventType: "PRODUCT_VIEW",
        productId: 101,
        anonymousId: identity,
        sessionId: identity,
        ts: new Date().toISOString(),
        page: "/xe-may",
        device: "mobile",
      },
      attempts: 1,
    },
  ]);
  const values = new Map<string, string>([
    ["motoshop.anonymous", identity],
    ["motoshop.tracking.queue", queued],
  ]);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) =>
      k === "motoshop.consent"
        ? "yes"
        : k.includes("anonymous")
          ? identity
          : values.get(k) || null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
  });
  const send = vi
    .spyOn(api, "post")
    .mockResolvedValue({ data: { accepted: 1 } } as AxiosResponse);
  cleanup = startTracking();
  await flushTracking();
  expect(send).toHaveBeenCalledOnce();
  expect(
    (send.mock.calls[0][1] as { events: { eventId: string }[] }).events[0]
      .eventId,
  ).toBe(eventId);
});
