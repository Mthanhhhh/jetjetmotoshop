import { beforeEach, afterEach, describe, expect, it } from "vitest";
import MockAdapter from "axios-mock-adapter";
import {
  api,
  sessionApi,
  refreshSession,
  invalidateSession,
  logout,
} from "./client";
import { useAuth } from "../store/auth";
import type { TokenResponse } from "./types";
const oldSession: TokenResponse = {
  accessToken: "expired",
  expiresIn: 1,
  user: {
    id: 1,
    username: "demo",
    fullName: "Khách demo",
    email: "demo@example.test",
    role: "ROLE_CUSTOMER",
    enabled: true,
  },
};
const fresh: TokenResponse = { ...oldSession, accessToken: "new-token" };
let calls: MockAdapter, sessions: MockAdapter;
beforeEach(() => {
  invalidateSession();
  calls = new MockAdapter(api);
  sessions = new MockAdapter(sessionApi, { delayResponse: 10 });
});
afterEach(() => {
  calls.restore();
  sessions.restore();
});
describe("Phiên SPA và refresh xoay vòng", () => {
  it("khôi phục phiên bằng cookie và header bảo vệ", async () => {
    sessions.onPost("/auth/refresh").reply(200, fresh);
    await refreshSession();
    expect(useAuth.getState().accessToken).toBe("new-token");
    expect(sessions.history.post[0].withCredentials).toBe(true);
    expect(sessions.history.post[0].headers?.["X-Requested-With"]).toBe(
      "MotoShop",
    );
  });
  it("ba request401 chỉ gọi refresh một lần rồi retry bằng token mới", async () => {
    useAuth.getState().setSession(oldSession);
    sessions.onPost("/auth/refresh").reply(200, fresh);
    calls
      .onGet("/protected")
      .reply((c) =>
        c.headers?.Authorization === "Bearer new-token"
          ? [200, { ok: true }]
          : [401],
      );
    const results = await Promise.all([
      api.get("/protected"),
      api.get("/protected"),
      api.get("/protected"),
    ]);
    expect(results.every((r) => r.data.ok)).toBe(true);
    expect(sessions.history.post).toHaveLength(1);
    expect(calls.history.get).toHaveLength(6);
  });
  it("không lặp refresh khi request retry vẫn401", async () => {
    useAuth.getState().setSession(oldSession);
    sessions.onPost("/auth/refresh").reply(200, fresh);
    calls.onGet("/protected").reply(401);
    await expect(api.get("/protected")).rejects.toThrow();
    expect(sessions.history.post).toHaveLength(1);
    expect(calls.history.get).toHaveLength(2);
  });
  it("refresh hết hạn xóa token và user khỏi bộ nhớ", async () => {
    useAuth.getState().setSession(oldSession);
    sessions.onPost("/auth/refresh").reply(401);
    calls.onGet("/protected").reply(401);
    await expect(api.get("/protected")).rejects.toThrow();
    expect(useAuth.getState().user).toBeNull();
    expect(useAuth.getState().accessToken).toBeNull();
  });
  it("guest401 không tạo vòng refresh", async () => {
    calls.onGet("/private").reply(401);
    await expect(api.get("/private")).rejects.toThrow();
    expect(sessions.history.post).toHaveLength(0);
  });
  it("request403 không refresh và giữ danh tính hiện tại", async () => {
    useAuth.getState().setSession(oldSession);
    calls.onGet("/admin").reply(403);
    await expect(api.get("/admin")).rejects.toThrow();
    expect(sessions.history.post).toHaveLength(0);
    expect(useAuth.getState().user?.id).toBe(1);
  });
  it("logout trong lúc refresh không hồi sinh phiên", async () => {
    sessions.onPost("/auth/refresh").reply(200, fresh);
    sessions.onPost("/auth/logout").reply(204);
    const pending = refreshSession().catch(() => null);
    await logout();
    await pending;
    expect(useAuth.getState().accessToken).toBeNull();
    expect(useAuth.getState().user).toBeNull();
  });
});
