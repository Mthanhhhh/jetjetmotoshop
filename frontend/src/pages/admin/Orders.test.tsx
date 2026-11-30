// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminOrderDetail } from "./Orders";
import { adminApi } from "../../api/admin";
import { api } from "../../api/client";
import type { Order } from "../../api/types";
import { useToast } from "../../components/ui";

let root: Root, container: HTMLDivElement, client: QueryClient, order: Order;
let received: number;
beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value() {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value() {
      this.removeAttribute("open");
    },
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  received = 0;
  order = {
    id: 1,
    userId: 2,
    status: "NEW",
    orderType: "RETAIL",
    paymentMethod: "CASH",
    totalAmount: 120,
    depositAmount: 0,
    createdAt: "2026-12-01T00:00:00Z",
    fulfillmentMethod: "DELIVERY",
    customerName: "Người nhận",
    phone: "0900000000",
    address: "Địa chỉ nhận hàng",
    note: "Gọi trước khi giao",
    items: [
      {
        id: 3,
        productId: 4,
        productNameSnapshot: "Mũ bảo hiểm",
        productType: "ACCESSORY",
        quantity: 1,
        unitPrice: 120,
        subtotal: 120,
      },
    ],
  };
  client.setQueryData(["admin-order", "1"], order);
  client.setQueryData(["cash-ledger", 1], []);
  vi.spyOn(adminApi, "order").mockImplementation(async () => order);
  vi.spyOn(adminApi, "orderStatus").mockImplementation(async (_id, status) => {
    order = { ...order, status };
    return order;
  });
  vi.spyOn(api, "get").mockImplementation(async () => ({
    data: received
      ? [
          {
            id: 1,
            kind: "CASH_TOTAL",
            amount: received,
            at: "2026-12-01T00:00:00Z",
          },
        ]
      : [],
  }));
  vi.spyOn(api, "post").mockImplementation(async (_path, body) => {
    received = (body as { receivedTotal: number }).receivedTotal;
    return { data: 1 };
  });
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  container.remove();
  useToast.getState().clear();
  vi.restoreAllMocks();
});
async function render() {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/admin/orders/1"]}>
          <Routes>
            <Route path="/admin/orders/:id" element={<AdminOrderDetail />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
}
async function changeStatus(status: string) {
  const select = container.querySelector<HTMLSelectElement>(
    '[aria-label="Chuyển trạng thái đơn"]',
  )!;
  await act(async () => {
    select.value = status;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const confirm = [
    ...container.querySelectorAll<HTMLButtonElement>("dialog button"),
  ].find((b) => b.textContent === "Xác nhận")!;
  await act(async () => {
    confirm.click();
  });
}
it("shows recipient, order lines, cash collection and status controls", async () => {
  await render();
  expect(container.textContent).toContain("Người nhận");
  expect(container.textContent).toContain("Mũ bảo hiểm");
  expect(container.textContent).toContain("Địa chỉ nhận hàng");
  expect(container.querySelector('input[name="amount"]')).not.toBeNull();
  expect(
    container.querySelector('[aria-label="Chuyển trạng thái đơn"]'),
  ).not.toBeNull();
  expect(container.querySelector('a[href="/chung-tu/1"]')).not.toBeNull();
});
it("shows chassis assignment and pickup transitions for a motorcycle order", async () => {
  order = {
    ...order,
    status: "CONFIRMED",
    fulfillmentMethod: "PICKUP",
    items: [{ ...order.items[0], productType: "MOTORBIKE", variantId: 5 }],
  };
  client.setQueryData(["admin-order", "1"], order);
  client.setQueryData(["available-vehicles", 5], []);
  await render();
  expect(container.textContent).toContain("Gán xe vào dòng đơn");
  const select = container.querySelector<HTMLSelectElement>(
    '[aria-label="Chuyển trạng thái đơn"]',
  )!;
  expect([...select.options].map((option) => option.value)).toContain(
    "READY_FOR_PICKUP",
  );
  expect([...select.options].map((option) => option.value)).not.toContain(
    "SHIPPING",
  );
});
it("confirms, ships, records cumulative cash and completes the order", async () => {
  await render();
  await changeStatus("CONFIRMED");
  await changeStatus("SHIPPING");
  const amount = container.querySelector<HTMLInputElement>(
    'input[name="amount"]',
  )!;
  amount.value = "120";
  await act(async () => {
    amount.form!.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });
  expect(api.post).toHaveBeenCalledWith("/admin/orders/1/cash-received", {
    receivedTotal: 120,
    expectedReceived: 0,
  });
  await changeStatus("DONE");
  expect(adminApi.orderStatus).toHaveBeenNthCalledWith(1, 1, "CONFIRMED");
  expect(adminApi.orderStatus).toHaveBeenNthCalledWith(2, 1, "SHIPPING");
  expect(adminApi.orderStatus).toHaveBeenNthCalledWith(3, 1, "DONE");
  expect(container.textContent).toContain("Đơn đã kết thúc.");
  expect(
    container.querySelector('[aria-label="Chuyển trạng thái đơn"]'),
  ).toBeNull();
});
it("keeps the order actionable when a status update is rejected", async () => {
  vi.mocked(adminApi.orderStatus).mockRejectedValueOnce({
    isAxiosError: true,
    response: { data: { message: "Cần thu đủ tiền" } },
  });
  await render();
  await changeStatus("CONFIRMED");
  expect(useToast.getState().message).toContain("Cần thu đủ tiền");
  expect(
    container.querySelector('[aria-label="Chuyển trạng thái đơn"]'),
  ).not.toBeNull();
});
