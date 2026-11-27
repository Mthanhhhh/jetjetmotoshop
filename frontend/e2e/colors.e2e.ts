import { test, expect } from "@playwright/test";
import type { Product } from "../src/api/types";

// All API traffic is fulfilled locally. This suite never writes cloud data or migrates SQL.
const product: Product = {
  id: 9901,
  sku: "DEMO-COLOR-UI",
  name: "Xe máy minh họa màu sắc",
  slug: "color-demo",
  type: "MOTORBIKE",
  brand: { id: 1, name: "MotoShop", slug: "demo" },
  category: { id: 1, name: "Xe demo", slug: "xe-demo" },
  price: 32000000,
  stockQuantity: 10,
  status: "ACTIVE",
  thumbnailUrl: "/art/scooter.svg",
  description: "Minh họa lựa chọn màu; dữ liệu kiểm thử giao diện cục bộ.",
  specs: { engineCc: "125" },
  features: [],
  gallery: [],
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
  tags: ["demo"],
  reviewCount: 0,
  avgRating: 0,
  detailsAvailable: true,
};
const empty = {
  content: [],
  page: 0,
  size: 10,
  totalElements: 0,
  totalPages: 0,
};
test.beforeEach(async ({ page }) => {
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/refresh")
        return route.fulfill({
          status: 401,
          json: { message: "Guest fixture" },
        });
      if (/\/products\/(color-demo|9901)$/.test(path))
        return route.fulfill({ json: product });
      if (path.endsWith("/products/no-color"))
        return route.fulfill({
          json: { ...product, id: 9902, slug: "no-color", colors: [] },
        });
      if (path === "/api/recommendations") return route.fulfill({ json: [] });
      if (path === "/api/products" || path.endsWith("/reviews"))
        return route.fulfill({ json: empty });
      return route.fulfill({ json: [] });
    },
  );
});

test("color selection changes actual SVG, URL and guest cart on desktop/mobile", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/san-pham/color-demo?mau=red&ref=demo");
  await expect(
    page.getByRole("button", { name: "Đỏ", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("img.detail-image")).toHaveAttribute(
    "src",
    "/art/colors/scooter-red.svg",
  );
  await expect
    .poll(() =>
      page
        .locator("img.detail-image")
        .evaluate(
          (image: HTMLImageElement) => image.complete && image.naturalWidth > 0,
        ),
    )
    .toBe(true);
  await page.getByRole("button", { name: "Từ chối", exact: true }).click();
  await page
    .getByRole("button", { name: "Thêm xe để đặt cọc", exact: true })
    .click();
  await page.getByRole("button", { name: "Đen", exact: true }).click();
  await expect(page).toHaveURL(/mau=black&ref=demo/);
  await page
    .getByRole("button", { name: "Thêm xe để đặt cọc", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Đóng thông báo", exact: true })
    .click();
  await page.screenshot({
    path: "../docs/screenshots/colors-desktop.png",
    fullPage: false,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Đen", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("img.detail-image")).toHaveAttribute(
    "src",
    "/art/colors/scooter-red.svg",
  );
  await page.screenshot({
    path: "../docs/screenshots/colors-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.goto("/gio-hang");
  await expect(page.locator(".cart-row")).toHaveCount(2);
  await expect(page.getByText("Màu: Đen", { exact: true })).toBeVisible();
  await expect(page.getByText("Màu: Đỏ", { exact: true })).toBeVisible();
  await page
    .locator(".cart-row")
    .filter({ hasText: "Màu: Đỏ" })
    .getByRole("button", { name: "Xóa", exact: true })
    .click();
  await expect(page.locator(".cart-row")).toHaveCount(1);
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("motoshop.cart") || "[]"),
  );
  expect(stored).toEqual([
    { productId: 9901, colorCode: "black", quantity: 1 },
  ]);
  expect(errors).toEqual([]);
});

test("products without colors have no picker", async ({ page }) => {
  await page.goto("/san-pham/no-color?mau=red");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("fieldset.color-options")).toHaveCount(0);
  await expect(page).not.toHaveURL(/mau=/);
});
