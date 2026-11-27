import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AxiosResponse } from "axios";
import { api } from "../../api/client";
import { startTracking, trackProduct } from "./tracker";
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
