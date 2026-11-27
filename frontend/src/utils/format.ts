export const money = (value: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
export const date = (value: string) =>
  new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(
    new Date(value),
  );
export const productName = (name: string) =>
  name.replace(/ Demo(?: (\d+))?$/, (_, n: string) => (n ? ` · ${n}` : ""));
