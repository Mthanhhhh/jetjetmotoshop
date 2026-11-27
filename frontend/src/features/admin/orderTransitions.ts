import type { Order } from "../../api/types";
export function orderTransitions(
  o: Pick<Order, "status" | "orderType" | "paymentMethod"> & {
    fulfillmentMethod?: string;
  },
) {
  if (o.status === "NEW") return ["CONFIRMED", "CANCELLED"];
  if (o.status === "CONFIRMED")
    return [
      o.fulfillmentMethod === "PICKUP" ? "READY_FOR_PICKUP" : "SHIPPING",
      "CANCELLED",
    ];
  if (o.status === "SHIPPING" || o.status === "READY_FOR_PICKUP")
    return ["DONE"];
  if (o.status === "PAID") return ["SHIPPING", "DONE", "CANCELLED"];
  return [];
}
