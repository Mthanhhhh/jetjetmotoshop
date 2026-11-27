import { test, expect, type Page } from "@playwright/test";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const password =
  process.env.E2E_DEMO_PASSWORD ||
  JSON.parse(readFileSync("../.cache/phase9-roles.json", "utf8")).password;
const fixtures = { orderId: 0, consultationId: 0 };
test.beforeAll(async ({ request }) => {
  const login = await request.post("/api/auth/login", {
    data: { username: "customer1", password },
  });
  expect(login.ok()).toBeTruthy();
  const headers = {
    Authorization: `Bearer ${(await login.json()).accessToken}`,
  };
  const cart = await request.post("/api/cart/items", {
    headers,
    data: { productId: 21, quantity: 1 },
  });
  expect(cart.ok()).toBeTruthy();
  const order = await request.post("/api/orders", {
    headers,
    data: {
      requestId: crypto.randomUUID(),
      orderType: "RETAIL",
      paymentMethod: "COD",
      customerName: "PHASE9 E2E TEST",
      phone: "0900000000",
      address: "PHASE9 E2E test address",
      note: "PHASE9_E2E_TEST_ONLY",
    },
  });
  expect(order.status()).toBe(201);
  fixtures.orderId = (await order.json()).id;
  const consultation = await request.post("/api/consultations", {
    headers,
    data: {
      productId: 1,
      requestType: "TEST_RIDE",
      customerName: "PHASE9 E2E TEST",
      phone: "0900000000",
      note: "PHASE9_E2E_TEST_ONLY",
    },
  });
  expect(consultation.status()).toBe(201);
  fixtures.consultationId = (await consultation.json()).id;
});
async function login(page: Page, user: string) {
  await page.goto("/dang-nhap");
  const deny = page.getByRole("button", { name: "Từ chối", exact: true });
  if (await deny.isVisible()) {
    await deny.click();
    await expect(
      page.getByRole("button", { name: "Tùy chọn riêng tư", exact: true }),
    ).toBeVisible();
  }
  await page.getByLabel("Tên đăng nhập", { exact: true }).fill(user);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/$/);
}
test("phase9 customer and seller routes respect roles without analytics requests", async ({
  page,
}) => {
  await login(page, "customer1");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/403$/);
  await expect(
    page.getByRole("heading", { name: "Bạn chưa có quyền truy cập" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await login(page, "seller1");
  let forbiddenCalls = 0;
  page.on("request", (r) => {
    if (/\/api\/admin\/(users|analytics|ai)/.test(r.url())) forbiddenCalls++;
  });
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Bán hàng", exact: true }),
  ).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Menu quản trị" });
  for (const label of [
    "Tổng quan",
    "Sản phẩm",
    "Đơn hàng",
    "Yêu cầu tư vấn",
    "Bài viết",
  ])
    await expect(
      nav.getByRole("link", { name: label, exact: true }),
    ).toBeVisible();
  for (const label of [
    "Người dùng",
    "Analytics hành vi",
    "Reindex VectorStore",
  ])
    await expect(
      nav.getByRole("link", { name: label, exact: true }),
    ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Hành vi người dùng", exact: true }),
  ).toHaveCount(0);
  for (const path of ["users", "analytics", "ai"]) {
    await page.goto(`/admin/${path}`);
    await expect(page).toHaveURL(/\/403$/);
  }
  expect(forbiddenCalls).toBe(0);
});
test("phase9 seller creates SQL plus Mongo motorbike and helmet, public details and staff workflows", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await login(page, "seller1");
  const stamp = Date.now();
  const created: { id: number; slug: string; type: string }[] = [];
  for (const type of ["MOTORBIKE", "ACCESSORY"]) {
    await page.goto("/admin/products/new");
    await expect(
      page.getByRole("heading", { name: "Thêm sản phẩm", exact: true }),
    ).toBeVisible();
    const bike = type === "MOTORBIKE";
    const name = bike
      ? `Xe tay ga Cobalt PHASE9 ${stamp}`
      : `Mũ fullface Nebula PHASE9 ${stamp}`;
    await page.getByLabel("Tên sản phẩm", { exact: true }).fill(name);
    await page
      .getByLabel("SKU", { exact: true })
      .fill(`PHASE9-${bike ? "BIKE" : "HELMET"}-${stamp}`);
    await page
      .getByLabel("Slug", { exact: true })
      .fill(`phase9-${bike ? "cobalt" : "nebula"}-${stamp}`);
    await page.getByLabel("Loại sản phẩm", { exact: true }).selectOption(type);
    await page.getByLabel("Thương hiệu", { exact: true }).selectOption("1");
    await page
      .getByLabel("Danh mục", { exact: true })
      .selectOption(bike ? "2" : "5");
    await page
      .getByLabel("Giá (VND)", { exact: true })
      .fill(bike ? "39000000" : "1800000");
    await page.getByLabel("Tồn kho", { exact: true }).fill("4");
    await page
      .getByLabel("Mô tả", { exact: true })
      .fill(
        bike
          ? "Xe tay ga Cobalt 155cc màu xanh coban, phanh ABS hai kênh, hộp số vô cấp tiết kiệm xăng cho đi làm. Dữ liệu thử PHASE9 hư cấu."
          : "Mũ bảo hiểm fullface Nebula sợi carbon màu tím ngân hà, kính chống sương, size XL cho đi phượt đường dài. Dữ liệu thử PHASE9 hư cấu.",
      );
    for (const [i, value] of (bike
      ? ["155", "Vô cấp", "Xăng", "125"]
      : ["XL", "Sợi carbon", "ECE 22.06"]
    ).entries())
      await page.getByLabel(`Giá trị ${i + 1}`, { exact: true }).fill(value);
    await page
      .getByLabel("Tags · mỗi dòng một mục", { exact: true })
      .fill("phase9\ndemo");
    const response = page.waitForResponse(
      (r) =>
        r.url().includes("/api/admin/products") &&
        r.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: "Lưu sản phẩm", exact: true })
      .click();
    const r = await response;
    expect(r.status()).toBe(201);
    const product = await r.json();
    expect(product.detailsAvailable).toBe(true);
    expect(product.status).toBe("ACTIVE");
    expect(product.specs[bike ? "engineCc" : "material"]).toBe(
      bike ? "155" : "Sợi carbon",
    );
    created.push({ id: product.id, slug: product.slug, type });
    await page.goto(`/san-pham/${product.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    await expect(page.locator(".specs")).toContainText(
      bike ? "155" : "Sợi carbon",
    );
  }
  writeFileSync(
    "../.cache/phase9-created-products.json",
    JSON.stringify(created),
  );
  await page.goto(`/admin/products/${created[1].id}/edit`);
  await expect(page.getByLabel("Thương hiệu", { exact: true })).toHaveValue(
    "1",
  );
  await expect(page.getByLabel("Danh mục", { exact: true })).toHaveValue("5");
  await page.getByLabel("Giá trị 1", { exact: true }).fill("XL");
  await page.getByRole("button", { name: "Lưu sản phẩm", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã lưu lõi SQL" }),
  ).toBeVisible();
  await page.goto(`/admin/orders/${fixtures.orderId}`);
  await page
    .getByLabel("Chuyển trạng thái đơn", { exact: true })
    .selectOption("SHIPPING");
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(page.locator(".admin-badge")).toHaveText("Đang giao");
  await page
    .getByLabel("Chuyển trạng thái đơn", { exact: true })
    .selectOption("DONE");
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(page.locator(".admin-badge")).toHaveText("Hoàn thành");
  await page.goto("/admin/consultations");
  await page
    .getByLabel(`Xử lý yêu cầu ${fixtures.consultationId}`)
    .selectOption("CONTACTED");
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(
    page.getByLabel(`Xử lý yêu cầu ${fixtures.consultationId}`),
  ).toBeVisible();
  await page
    .getByLabel(`Xử lý yêu cầu ${fixtures.consultationId}`)
    .selectOption("DONE");
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(
    page.getByLabel(`Xử lý yêu cầu ${fixtures.consultationId}`),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("phase9 admin has full dashboard, articles and users", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await login(page, "admin1");
  await page.goto("/admin");
  for (const name of ["Người dùng", "Analytics hành vi", "Reindex VectorStore"])
    await expect(
      page
        .getByRole("navigation", { name: "Menu quản trị" })
        .getByRole("link", { name, exact: true }),
    ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Hành vi người dùng", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Phễu chuyển đổi theo phiên" }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Đơn hàng theo trạng thái", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "../docs/screenshots/phase9-dashboard-desktop.png",
    fullPage: true,
  });
  await page.goto("/admin/articles");
  await page
    .getByRole("button", { name: "Thêm bài viết", exact: true })
    .click();
  const slug = `phase9-ui-article-${Date.now()}`;
  await page.getByLabel("Tiêu đề", { exact: true }).fill("PHASE9 UI ARTICLE");
  await page.getByLabel("Slug bài viết", { exact: true }).fill(slug);
  await page
    .getByLabel("Nội dung", { exact: true })
    .fill(
      "Nội dung bài viết thử nghiệm PHASE9 UI, không phải chính sách cửa hàng thật.",
    );
  await page
    .getByLabel("Trạng thái bài", { exact: true })
    .selectOption("ACTIVE");
  await page.getByRole("button", { name: "Lưu bài viết", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Thêm bài viết", exact: true })
    .click();
  await expect(page.getByLabel("Tiêu đề", { exact: true })).toHaveValue("");
  await page.getByRole("button", { name: "Đóng", exact: true }).click();
  await page.goto(`/bai-viet/${slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "PHASE9 UI ARTICLE",
  );
  await page.goto("/admin/users");
  await expect(
    page.getByRole("heading", { name: "Người dùng", exact: true }),
  ).toBeVisible();
  await page.goto("/admin/ai");
  await expect(
    page.getByRole("button", { name: "Reindex dữ liệu hiện tại" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/products");
  await expect(
    page.getByRole("heading", { name: "Sản phẩm", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "../docs/screenshots/phase9-products-mobile.png",
    fullPage: false,
  });
  expect(errors).toEqual([]);
});
mkdirSync("../docs/screenshots", { recursive: true });

test("phase9 reindex button and true semantic search", async ({ page }) => {
  test.skip(
    process.env.E2E_REINDEX !== "1",
    "Opt-in: calls the real embedding provider for the whole catalog",
  );
  test.setTimeout(420000);
  const created = JSON.parse(
    readFileSync("../.cache/phase9-created-products.json", "utf8"),
  );
  await login(page, "admin1");
  await page.goto("/admin/ai");
  await page
    .getByRole("button", { name: "Reindex dữ liệu hiện tại", exact: true })
    .click();
  const completed = page.waitForResponse(
    (r) =>
      r.url().includes("/api/admin/ai/reindex") &&
      r.request().method() === "POST",
    { timeout: 330000 },
  );
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  const response = await completed;
  expect(response.status()).toBe(200);
  const output: Record<string, unknown> = { reindex: await response.json() };
  await expect(
    page.getByRole("status").filter({ hasText: "Hoàn tất:" }),
  ).toBeVisible();
  for (const p of created) {
    const query =
      p.type === "MOTORBIKE"
        ? "xe tay ga 155cc Cobalt xanh coban ABS đi làm"
        : "mũ bảo hiểm fullface sợi carbon Nebula tím ngân hà";
    const result = await page.request.get("/api/products/semantic-search", {
      params: { q: query, type: p.type },
      timeout: 90000,
    });
    expect(result.status()).toBe(200);
    const hits = await result.json();
    const hit = hits.find(
      (h: { product: { id: number } }) => h.product.id === p.id,
    );
    expect(hit).toBeTruthy();
    expect(hit.mode).toBe("semantic");
    output[p.type] = {
      id: p.id,
      similarity: hit.similarity,
      mode: hit.mode,
      results: hits.length,
    };
  }
  writeFileSync(
    "../.cache/phase9-reindex-proof.json",
    JSON.stringify(output, null, 2),
  );
});

test("phase9 admin user controls lock and change only the disposable test account", async ({
  page,
  request,
}) => {
  const username = `phase9_permissions_${Date.now()}`;
  const r = await request.post("/api/auth/register", {
    data: {
      username,
      password,
      email: `${username}@example.test`,
      fullName: "PHASE9 PERMISSION TEST",
    },
  });
  expect(r.status()).toBe(201);
  await login(page, "admin1");
  await page.goto("/admin/users");
  const row = page.locator("tbody tr").filter({ hasText: username });
  for (let i = 0; i < 30 && !(await row.count()); i++) {
    const next = page.getByRole("button", { name: "Tiếp", exact: true });
    await expect(next).toBeEnabled();
    await next.click();
    await expect(
      page.getByRole("status").filter({ hasText: "Đang tải" }),
    ).toHaveCount(0);
  }
  await expect(row).toHaveCount(1);
  await row
    .getByRole("button", { name: "Khóa tài khoản", exact: true })
    .click();
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(
    row.getByRole("button", { name: "Mở khóa", exact: true }),
  ).toBeVisible();
  await row
    .getByLabel(`Vai trò ${username}`, { exact: true })
    .selectOption("ROLE_SELLER");
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(
    row.getByLabel(`Vai trò ${username}`, { exact: true }),
  ).toHaveValue("ROLE_SELLER");
  await row.getByRole("button", { name: "Mở khóa", exact: true }).click();
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(
    row.getByRole("button", { name: "Khóa tài khoản", exact: true }),
  ).toBeVisible();
  await row
    .getByLabel(`Vai trò ${username}`, { exact: true })
    .selectOption("ROLE_CUSTOMER");
  await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(
    row.getByLabel(`Vai trò ${username}`, { exact: true }),
  ).toHaveValue("ROLE_CUSTOMER");
});
