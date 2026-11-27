import { afterEach, beforeEach, expect, it, vi } from "vitest";
import MockAdapter from "axios-mock-adapter";
import { sessionApi } from "../../api/client";
import { useAuth } from "../../store/auth";
import { streamChat } from "./client";
let auth: MockAdapter;
const user = {
  id: 1,
  username: "test",
  fullName: "Test",
  email: "test@example.test",
  role: "ROLE_CUSTOMER" as const,
  enabled: true,
};
beforeEach(() => {
  useAuth.getState().setSession({ accessToken: "expired", expiresIn: 1, user });
  auth = new MockAdapter(sessionApi);
});
afterEach(() => {
  auth.restore();
  vi.unstubAllGlobals();
});
it("refreshes 401 before SSE exactly once and sends the fresh token", async () => {
  auth
    .onPost("/auth/refresh")
    .reply(200, { accessToken: "fresh", expiresIn: 60, user });
  const send = vi
    .fn()
    .mockResolvedValueOnce(new Response("", { status: 401 }))
    .mockResolvedValueOnce(
      new Response("event: done\ndata: {}\n\n", {
        headers: { "Content-Type": "text/event-stream" },
      }),
    );
  vi.stubGlobal("fetch", send);
  await streamChat(
    { message: "hello" },
    new AbortController().signal,
    () => {},
  );
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[1][1].headers.Authorization).toBe("Bearer fresh");
  expect(auth.history.post).toHaveLength(1);
});
it("never resends an accepted stream when the connection ends halfway", async () => {
  const send = vi.fn().mockResolvedValue(
    new Response('event: delta\ndata: {"text":"Nội dung dở"}\n\n', {
      headers: { "Content-Type": "text/event-stream" },
    }),
  );
  vi.stubGlobal("fetch", send);
  await expect(
    streamChat({ message: "hello" }, new AbortController().signal, () => {}),
  ).rejects.toThrow("ngắt");
  expect(send).toHaveBeenCalledOnce();
  expect(auth.history.post).toHaveLength(0);
});
it("surfaces 429 retry information without retrying the message", async () => {
  const send = vi
    .fn()
    .mockResolvedValue(
      new Response("{}", { status: 429, headers: { "Retry-After": "60" } }),
    );
  vi.stubGlobal("fetch", send);
  await expect(
    streamChat({ message: "hello" }, new AbortController().signal, () => {}),
  ).rejects.toThrow("60 giây");
  expect(send).toHaveBeenCalledOnce();
});
