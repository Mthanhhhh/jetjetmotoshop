// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import type { Product } from "../../api/types";
import { ProductColorPicker, ProductGallery } from "./ProductColors";
import { useProductColor } from "../../hooks/useProductColor";
import { AddToCart } from "../cart/AddToCart";
import { useGuestCart } from "../cart/guest";
import { useAuth } from "../../store/auth";
import { sales } from "../../api/sales";

const product: Product = {
  id: 1,
  sku: "DEMO-1",
  name: "Xe minh họa",
  slug: "demo",
  type: "MOTORBIKE",
  brand: { id: 1, name: "Demo", slug: "demo" },
  category: { id: 1, name: "Demo", slug: "demo" },
  price: 100,
  stockQuantity: 5,
  status: "ACTIVE",
  thumbnailUrl: "/art/default.svg",
  description: null,
  specs: {},
  features: [],
  gallery: ["/art/default-detail.svg"],
  colors: [
    {
      name: "Đen",
      code: "black",
      hex: "#242831",
      image: "/art/colors/scooter-black.svg",
      gallery: ["/art/colors/scooter-black-detail.svg"],
    },
    {
      name: "Đỏ",
      code: "red",
      hex: "#bc303b",
      image: "/art/colors/scooter-red.svg",
      gallery: ["/art/colors/scooter-red-detail.svg"],
    },
  ],
  compatibleModels: [],
  tags: [],
  reviewCount: 0,
  avgRating: 0,
  detailsAvailable: true,
};
let element: HTMLDivElement, root: Root, cache: QueryClient;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.clear();
  useGuestCart.setState({ items: [] });
  useAuth.setState({ user: null });
  element = document.createElement("div");
  document.body.append(element);
  root = createRoot(element);
  cache = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  cache.setQueryData(["variants", 1], []);
});
afterEach(async () => {
  await act(async () => root.unmount());
  cache.clear();
  element.remove();
  vi.restoreAllMocks();
});

function Purchase({ item }: { item: Product }) {
  const { selected, select } = useProductColor(item);
  const location = useLocation();
  return (
    <>
      <ProductGallery
        key={selected?.code || "none"}
        product={item}
        color={selected}
      />
      <ProductColorPicker
        colors={item.colors}
        selected={selected}
        onSelect={select}
      />
      <AddToCart product={item} colorCode={selected?.code ?? null} />
      <output>{location.search}</output>
    </>
  );
}
async function mount(item = product, path = "/san-pham/1") {
  await act(async () =>
    root.render(
      <QueryClientProvider client={cache}>
        <MemoryRouter initialEntries={[path]}>
          <Purchase item={item} />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
}
const image = () =>
  element
    .querySelector<HTMLImageElement>("img.detail-image")!
    .getAttribute("src");
const button = (name: string) =>
  Array.from(element.querySelectorAll("button")).find((b) =>
    b.textContent?.includes(name),
  )!;

it("defaults to first color, keyboard selection switches hero/gallery and URL", async () => {
  await mount();
  expect(button("Đen").getAttribute("aria-pressed")).toBe("true");
  expect(image()).toBe("/art/colors/scooter-black.svg");
  await act(async () =>
    button("Đen").dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    ),
  );
  expect(button("Đỏ").getAttribute("aria-pressed")).toBe("true");
  expect(document.activeElement).toBe(button("Đỏ"));
  expect(image()).toBe("/art/colors/scooter-red.svg");
  expect(element.querySelector("output")!.textContent).toContain("mau=red");
  await act(async () =>
    element
      .querySelector<HTMLButtonElement>('[aria-label="Xem ảnh 2 · Đỏ"]')!
      .click(),
  );
  expect(image()).toBe("/art/colors/scooter-red-detail.svg");
  await act(async () => button("Đen").click());
  expect(image()).toBe("/art/colors/scooter-black.svg");
});

it("shared URL preselects red and guest cart keeps two colored lines", async () => {
  await mount(product, "/san-pham/1?mau=red&ref=share");
  expect(image()).toContain("red.svg");
  await act(async () => button("Thêm xe").click());
  await act(async () => button("Đen").click());
  await act(async () => button("Thêm xe").click());
  expect(useGuestCart.getState().items).toEqual([
    { productId: 1, colorCode: "red", quantity: 1 },
    { productId: 1, colorCode: "black", quantity: 1 },
  ]);
  expect(element.querySelector("output")!.textContent).toContain("ref=share");
});

it("authenticated add passes the selected color to the sales API", async () => {
  useAuth.setState({
    user: {
      id: 7,
      username: "demo",
      fullName: "Demo",
      email: "demo@example.test",
      role: "ROLE_CUSTOMER",
      enabled: true,
    },
  });
  const add = vi
    .spyOn(sales, "add")
    .mockResolvedValue({ items: [], totalAmount: 0 });
  await mount(product, "/san-pham/1?mau=red");
  await act(async () => button("Thêm xe").click());
  expect(add).toHaveBeenCalledWith(1, 1, "red", null);
});

it("no-color products hide controls and send null; colors without their own images use defaults", async () => {
  useAuth.setState({
    user: {
      id: 7,
      username: "demo",
      fullName: "Demo",
      email: "demo@example.test",
      role: "ROLE_CUSTOMER",
      enabled: true,
    },
  });
  const add = vi
    .spyOn(sales, "add")
    .mockResolvedValue({ items: [], totalAmount: 0 });
  const noColor = { ...product, colors: [] };
  await mount(noColor, "/san-pham/1?mau=red");
  expect(element.querySelector("fieldset")).toBeNull();
  expect(image()).toBe("/art/default.svg");
  expect(element.querySelector("output")!.textContent).toBe("");
  await act(async () => button("Thêm xe").click());
  expect(add).toHaveBeenCalledWith(1, 1, null, null);
  await act(async () =>
    root.render(
      <QueryClientProvider client={cache}>
        <MemoryRouter>
          <Purchase
            item={{
              ...product,
              colors: [{ ...product.colors[0], image: null, gallery: [] }],
            }}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  expect(image()).toBe("/art/default.svg");
});
