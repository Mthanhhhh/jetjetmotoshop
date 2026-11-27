// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { ChatOrderDrafts, type Draft } from "./ChatOrderDrafts";
const state = vi.hoisted(() => ({
  user: null as null | {
    id: number;
    role: "ROLE_CUSTOMER" | "ROLE_ADMIN";
    username: string;
    email: string;
    fullName: string;
    enabled: boolean;
  },
}));
vi.mock("../../store/auth", () => ({
  useAuth: (selector: (s: { user: typeof state.user }) => unknown) =>
    selector({ user: state.user }),
}));
afterEach(() => {
  state.user = null;
});
function render(highValue: boolean, role: "ROLE_CUSTOMER" | "ROLE_ADMIN") {
  state.user = {
    id: 1,
    role,
    username: "test",
    email: "test@example.test",
    fullName: "Test",
    enabled: true,
  };
  const q = new QueryClient();
  const draft: Draft = {
    id: crypto.randomUUID(),
    expiresAt: new Date(Date.now() + 900000).toISOString(),
    policy: "Chỉ nhận tiền mặt",
    orderId: null,
    quote: {
      highValue,
      subtotal: highValue ? 25000000 : 100000,
      deliveryFee: 10000,
      items: [
        {
          productId: 1,
          variantId: 2,
          name: "Sản phẩm",
          color: "Đen",
          size: null,
          quantity: 1,
          unitPrice: 100000,
          gift: false,
        },
      ],
    },
  };
  q.setQueryData(["chat-order-drafts", 1], [draft]);
  const html = renderToStaticMarkup(
    <QueryClientProvider client={q}>
      <MemoryRouter>
        <ChatOrderDrafts />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  q.clear();
  const div = document.createElement("div");
  div.innerHTML = html;
  return div;
}
it("requires store collection and explicit acknowledgements for high value orders", () => {
  const div = render(true, "ROLE_CUSTOMER");
  const select = div.querySelector("select")!;
  expect(select.disabled).toBe(true);
  expect(select.value).toBe("PICKUP");
  expect(
    div.querySelector('input[name="pickup"]')?.hasAttribute("required"),
  ).toBe(true);
  expect(div.querySelectorAll('input[type="checkbox"][required]')).toHaveLength(
    2,
  );
  expect(div.textContent).toContain("Xác nhận tạo đơn");
});
it("offers delivery for accessory orders and hides buying from the admin", () => {
  const div = render(false, "ROLE_CUSTOMER");
  expect(div.querySelector("select")?.disabled).toBe(false);
  expect(
    div.querySelector('textarea[name="address"]')?.hasAttribute("required"),
  ).toBe(true);
  expect(render(true, "ROLE_ADMIN").textContent).toBe("");
});
