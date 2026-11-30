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
      {
        id: 1,
        kind: "CASH_TOTAL",
        amount: cancelled ? 120 : 80,
        at: "2026-11-27T00:00:00Z",
      },
      ...(kind === "REFUND"
        ? [
            {
              id: 2,
              kind: "CASH_REFUND",
              amount: 80,
              at: "2026-11-27T00:00:00Z",
            },
          ]
        : []),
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

it("limits refunds to the remaining collected cash", () => {
  const view = renderLedger("REFUND", true);
  expect(view.querySelector('input[name="amount"]')?.getAttribute("max")).toBe(
    "40",
  );

  expect(view.textContent).toContain("Xác nhận đã hoàn tiền");
});

it("uses the cumulative total for cash confirmation", () => {
  const view = renderLedger("RECEIPT", false);
  expect(view.querySelector('input[name="amount"]')?.getAttribute("max")).toBe(
    "120",
  );
  expect(view.querySelector('input[name="amount"]')?.getAttribute("min")).toBe(
    "81",
  );
  expect(view.textContent).toContain("Xác nhận đã nhận tiền");
});
