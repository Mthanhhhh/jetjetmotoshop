import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { sales } from "../../api/sales";
import {
  useGuestCart,
  mergeGuestCart,
  acknowledgeMerge,
  readGuest,
} from "./guest";
let value = "[]";
const storage = new Map<string, string>();
beforeEach(() => {
  storage.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) =>
      key === "motoshop.cart" ? value : storage.get(key) || null,
    removeItem: (key: string) => storage.delete(key),
    setItem: (_k: string, v: string) => {
      if (_k === "motoshop.cart") value = v;
      else storage.set(_k, v);
    },
  });
  acknowledgeMerge();
  useGuestCart.setState({ items: [] });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("rejects corrupt persisted lines and caps merged quantities", () => {
  value = JSON.stringify([
    { productId: 1, quantity: 80 },
    { productId: 1, quantity: 30 },
    { productId: -1, quantity: 1 },
    { productId: 2, quantity: 0 },
  ]);
  expect(readGuest()).toEqual([{ productId: 1, quantity: 99 }]);
});
it("single-flight merge preserves additions made in flight", async () => {
  useGuestCart.getState().set([{ productId: 1, quantity: 2 }]);
  let resolve!: () => void;
  const mock = vi.spyOn(sales, "merge").mockImplementation(
    () =>
      new Promise((r) => {
        resolve = () => r({ items: [], totalAmount: 0 });
      }),
  );
  const a = mergeGuestCart(),
    b = mergeGuestCart();
  useGuestCart.getState().set([
    { productId: 1, quantity: 3 },
    { productId: 2, quantity: 1 },
  ]);
  resolve();
  await Promise.all([a, b]);
  expect(mock).toHaveBeenCalledTimes(1);
  expect(useGuestCart.getState().items).toEqual([
    { productId: 1, quantity: 1 },
    { productId: 2, quantity: 1 },
  ]);
});
it("keeps cart after ambiguous failure and blocks automatic double merge", async () => {
  useGuestCart.getState().set([{ productId: 3, quantity: 1 }]);
  const mock = vi.spyOn(sales, "merge").mockRejectedValue(new Error("network"));
  await expect(mergeGuestCart()).rejects.toThrow();
  await expect(mergeGuestCart()).rejects.toThrow("chưa rõ kết quả");
  expect(mock).toHaveBeenCalledTimes(1);
  expect(useGuestCart.getState().items).toHaveLength(1);
});

it("keeps different colors separate and coalesces only the same code", () => {
  value = JSON.stringify([
    { productId: 1, colorCode: "red", quantity: 1 },
    { productId: 1, colorCode: "black", quantity: 2 },
    { productId: 1, colorCode: "red", quantity: 2 },
  ]);
  expect(readGuest()).toEqual([
    { productId: 1, colorCode: "red", quantity: 3 },
    { productId: 1, colorCode: "black", quantity: 2 },
  ]);
});
it("merge preserves an added line in a different color during the request", async () => {
  useGuestCart
    .getState()
    .set([{ productId: 1, colorCode: "red", quantity: 1 }]);
  let done!: () => void;
  vi.spyOn(sales, "merge").mockImplementation(
    () =>
      new Promise((resolve) => {
        done = () => resolve({ items: [], totalAmount: 0 });
      }),
  );
  const pending = mergeGuestCart();
  useGuestCart.getState().set([
    { productId: 1, colorCode: "red", quantity: 1 },
    { productId: 1, colorCode: "black", quantity: 1 },
  ]);
  done();
  await pending;
  expect(useGuestCart.getState().items).toEqual([
    { productId: 1, colorCode: "black", quantity: 1 },
  ]);
});
