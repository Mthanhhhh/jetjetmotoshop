import { it, expect } from "vitest";
import { orderTransitions } from "./orderTransitions";
it("requires confirmation before shipping a cash order", () => {
  expect(
    orderTransitions({
      status: "NEW",
      orderType: "RETAIL",
      paymentMethod: "COD",
    }),
  ).toEqual(["CONFIRMED", "CANCELLED"]);
  expect(
    orderTransitions({
      status: "CONFIRMED",
      orderType: "RETAIL",
      paymentMethod: "COD",
      fulfillmentMethod: "DELIVERY",
    }),
  ).toEqual(["SHIPPING", "CANCELLED"]);
});
it("pickup goes through ready status", () => {
  expect(
    orderTransitions({
      status: "CONFIRMED",
      orderType: "RETAIL",
      paymentMethod: "COD",
      fulfillmentMethod: "PICKUP",
    }),
  ).toEqual(["READY_FOR_PICKUP", "CANCELLED"]);
  expect(
    orderTransitions({
      status: "READY_FOR_PICKUP",
      orderType: "RETAIL",
      paymentMethod: "COD",
    }),
  ).toEqual(["DONE"]);
});
it("terminal orders cannot transition and shipping cannot cancel", () => {
  for (const status of ["DONE", "CANCELLED"])
    expect(
      orderTransitions({ status, orderType: "RETAIL", paymentMethod: "COD" }),
    ).toEqual([]);
  expect(
    orderTransitions({
      status: "SHIPPING",
      orderType: "RETAIL",
      paymentMethod: "COD",
    }),
  ).toEqual(["DONE"]);
});
