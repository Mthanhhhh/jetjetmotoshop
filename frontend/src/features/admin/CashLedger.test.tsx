// @vitest-environment jsdom
import { expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { CashLedger } from "./CashLedger";

function renderLedger(kind: "RECEIPT" | "REFUND", cancelled: boolean) {
  const client = new QueryClient();
  client.setQueryData(
    ["cash-ledger", 1],
    [
      { id: 1, kind: "CASH_RECEIPT", amount: 120, at: "2026-11-27T00:00:00Z" },
      ...(kind === "REFUND"
        ? [
            {
              id: 2,
              kind: "CASH_REFUND",
              amount: 120,
              at: "2026-11-27T00:00:00Z",
            },
          ]
        : []),
      {
        id: 3,
        kind: "REVERSE_" + kind,
        amount: 120,
        at: "2026-11-27T00:00:00Z",
      },
      { id: 4, kind: "CASH_" + kind, amount: 80, at: "2026-11-27T00:00:00Z" },
    ],
  );
  client.setQueryData(["cash-documents", 1], []);
  const markup = renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <CashLedger orderId={1} total={120} cancelled={cancelled} />
    </QueryClientProvider>,
  );
  const container = document.createElement("div");
  container.innerHTML = markup;
  client.clear();
  return container;
}

it("allows refunding the remaining 40 after a refund of 120 is corrected to 80", () => {
  const view = renderLedger("REFUND", true);
  expect(view.querySelector('input[name="amount"]')?.getAttribute("max")).toBe(
    "40",
  );
  expect(view.textContent).toContain("Đảo phiếu hoàn");
  expect(view.textContent).toContain("Xác nhận đã hoàn tiền");
});

it("collects only the remaining 40 after a receipt of 120 is corrected to 80", () => {
  const view = renderLedger("RECEIPT", false);
  expect(view.querySelector('input[name="amount"]')?.getAttribute("max")).toBe(
    "40",
  );
  expect(view.textContent).toContain("Đảo phiếu thu");
  expect(view.textContent).toContain("Xác nhận đã nhận tiền");
});