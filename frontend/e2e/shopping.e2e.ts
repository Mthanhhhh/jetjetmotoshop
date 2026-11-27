import { test, expect } from "@playwright/test";
import { writeFileSync, mkdirSync } from "node:fs";
const proof = {
  username: `phase8_chat_ui_${Date.now()}`,
  password: `P8!${Date.now()}ChatTest`,
};
test.beforeAll(async ({ request }) => {
  const response = await request.post("/api/auth/register", {
    data: {
      ...proof,
      email: `${proof.username}@example.test`,
      fullName: "PHASE8 CHAT UI TEST",
    },
  });
  expect(response.status()).toBe(201);
});
test("guest shopping, consent, login merge, checkout, cancel, profile and session", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let batches = 0;
  page.on("request", (r) => {
    if (r.url().includes("/track/events")) batches++;
  });
  await page.goto("/san-pham/1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Honda Vision",
  );
  await page.getByRole("button", { name: "Đồng ý", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Tùy chọn riêng tư · Đã đồng ý",
      exact: true,
    }),
  ).toBeVisible();
  await page.goto("/san-pham/2");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Yamaha");
  await page.goto("/san-pham/21");
  await page.getByRole("button", { name: "Thêm vào giỏ", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã thêm" }),
  ).toBeVisible();
  const reco = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Gợi ý cho bạn", exact: true }),
  });
  await expect(reco.locator(".product-card")).toHaveCount(4);
  await reco.locator(".product-card").first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(1300);
  await reco.locator(".product-card a").first().click();
  await expect.poll(() => batches).toBeGreaterThan(0);
  const username = `phase8_ui_${Date.now()}`,
    password = `P8!${Date.now()}UiPass`;
  await page.goto("/dang-ky");
  await page.getByLabel("Họ và tên", { exact: true }).fill("PHASE8 UI TEST");
  await page.getByLabel("Tên đăng nhập", { exact: true }).fill(username);
  await page
    .getByLabel("Email", { exact: true })
    .fill(`${username}@example.test`);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await page.getByLabel("Xác nhận mật khẩu", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Tạo tài khoản", exact: true })
    .click();
  await expect(page).toHaveURL(/dang-nhap/);
  await page.getByLabel("Tên đăng nhập", { exact: true }).fill(username);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/5178\/$/);
  await page.goto("/gio-hang");
  await expect(page.locator(".cart-row")).toHaveCount(1);
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("motoshop.cart") || "[]"),
    ),
  ).toEqual([]);
  await page.getByRole("link", { name: "Tiến hành đặt hàng" }).click();
  await page.getByLabel("Số điện thoại", { exact: true }).fill("0900000000");
  await page
    .getByLabel("Địa chỉ", { exact: true })
    .fill("PHASE8 UI TEST ADDRESS");
  await page.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Xác nhận đặt hàng", exact: true })
    .click();
  await expect(page).toHaveURL(/don-hang\/\d+$/);
  await expect(page.getByText("Chờ xử lý", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Hủy đơn", exact: true }).click();
  await page
    .getByRole("button", { name: "Xác nhận hủy đơn", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Đã hủy", exact: true }),
  ).toBeVisible();
  await page.goto("/ho-so");
  await page.getByLabel("Họ tên", { exact: true }).fill("PHASE8 UI UPDATED");
  await page.getByLabel("Số điện thoại", { exact: true }).fill("0900000000");
  await page.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã lưu" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Họ tên", { exact: true })).toHaveValue(
    "PHASE8 UI UPDATED",
  );
  await page.waitForTimeout(31000);
  const refreshed = page.waitForResponse(
    (r) => r.url().includes("/api/auth/refresh") && r.status() === 200,
  );
  await page.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await refreshed;
  await expect(
    page.getByRole("status").filter({ hasText: "Đã lưu" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((k) => /token/i.test(k)),
    ),
  ).toEqual([]);
  await page.goto("/don-hang");
  await expect(
    page.getByRole("heading", { name: "Đơn hàng của tôi", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".order-row")).toHaveCount(1);
  await page.screenshot({
    path: "../docs/screenshots/phase8-orders-desktop.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
  writeFileSync(
    "../.cache/phase8-browser-account.json",
    JSON.stringify({
      username,
      password,
      batches,
      anonymousId: await page.evaluate(() =>
        localStorage.getItem("motoshop.anonymousId"),
      ),
    }),
  );
});
test("mobile chat UI, history and consent off", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  if (process.env.E2E_LIVE_CHAT !== "1") {
    let replied = false;
    await page.route("**/api/chat/history*", (route) =>
      route.fulfill({
        json: replied
          ? [
              {
                conversationId: "phase8-replay",
                updatedAt: new Date().toISOString(),
                messages: [
                  { role: "USER", text: "Xe máy Honda Vision" },
                  {
                    role: "ASSISTANT",
                    text: "Phản hồi kiểm thử giao diện SSE.",
                  },
                ],
              },
            ]
          : [],
      }),
    );
    await page.route("**/api/chat", async (route) => {
      replied = true;
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: 'event: meta\ndata: {"conversationId":"phase8-replay"}\n\nevent: delta\ndata: {"text":"Phản hồi kiểm thử giao diện SSE: Honda Vision. Giá hiện tại nằm trên thẻ sản phẩm từ API."}\n\nevent: products\ndata: {"productIds":[1]}\n\nevent: done\ndata: {}\n\n',
      });
    });
  }
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/dang-nhap");
  await page.getByRole("button", { name: "Từ chối", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Tùy chọn riêng tư", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Tên đăng nhập", { exact: true }).fill(proof.username);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(proof.password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/5178\/$/);
  await page.getByRole("button", { name: "Mở tư vấn MotoShop" }).click();
  await page
    .getByLabel("Câu hỏi tư vấn")
    .fill(
      "Cho tôi biết giá và thông số xe máy Honda Vision (id 1). Hãy dùng getProductDetail và trả lời ngắn gọn.",
    );
  await page.getByRole("button", { name: "Gửi câu hỏi", exact: true }).click();
  if (process.env.E2E_LIVE_CHAT === "1")
    await expect(
      page.getByRole("button", { name: "Dừng trả lời" }),
    ).toBeVisible();
  await expect(
    page.locator(".chat-message.from-assistant .product-card"),
  ).toHaveCount(1, { timeout: 140000 });
  await expect(
    page.locator(".chat-message.from-assistant .product-card h3"),
  ).toContainText("Honda Vision");
  await expect(page.getByRole("button", { name: "Dừng trả lời" })).toHaveCount(
    0,
    { timeout: 15000 },
  );
  await page.screenshot({
    path: "../docs/screenshots/phase8-chat-mobile.png",
    fullPage: false,
  });
  await page.getByRole("button", { name: "Cuộc trò chuyện mới" }).click();
  await page.getByLabel("Lịch sử tư vấn").selectOption({ index: 1 });
  await expect(page.locator(".chat-message")).not.toHaveCount(0);
  await page.getByRole("button", { name: "Đóng tư vấn" }).click();
  let events = 0;
  page.on("request", (r) => {
    if (r.url().includes("/track/events")) events++;
  });
  await page.goto("/san-pham/1");
  await page.goto("/tim-kiem?q=Honda");
  await page.waitForTimeout(6000);
  expect(events).toBe(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
mkdirSync("../docs/screenshots", { recursive: true });

mkdirSync("../.cache", { recursive: true });
