import axios, { AxiosError } from "axios";
import type { InternalAxiosRequestConfig } from "axios";
import type { ApiError, TokenResponse } from "./types";
import { useAuth } from "../store/auth";
export const sessionApi = axios.create({
  baseURL: "/api",
  withCredentials: true,
  timeout: 15000,
  headers: { "X-Requested-With": "MotoShop" },
});
export const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
  timeout: 20000,
});
let pendingRefresh: Promise<TokenResponse> | null = null;
let generation = 0;
export function invalidateSession() {
  generation++;
  useAuth.getState().clear();
}
export function refreshSession() {
  if (!pendingRefresh) {
    const started = generation;
    pendingRefresh = sessionApi
      .post<TokenResponse>("/auth/refresh")
      .then(({ data }) => {
        if (started !== generation) throw new Error("Phiên đã kết thúc");
        useAuth.getState().setSession(data);
        return data;
      })
      .catch((error) => {
        if (started === generation) useAuth.getState().clear();
        throw error;
      })
      .finally(() => {
        pendingRefresh = null;
      });
  }
  return pendingRefresh;
}
api.interceptors.request.use((config) => {
  const token = useAuth.getState().accessToken;
  if (token) config.headers.set("Authorization", `Bearer ${token}`);
  return config;
});
type RetriedConfig = InternalAxiosRequestConfig & { _retried?: boolean };
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetriedConfig | undefined;
    // Request công khai không tự gọi refresh khi guest bị từ chối ở một API riêng.
    if (
      error.response?.status !== 401 ||
      !config ||
      config._retried ||
      !config.headers.get("Authorization")
    )
      throw error;
    config._retried = true;
    const current = useAuth.getState().accessToken;
    const sent = config.headers.get("Authorization");
    if (current && sent !== `Bearer ${current}`) {
      config.headers.set("Authorization", `Bearer ${current}`);
      return api(config);
    }
    const session = await refreshSession();
    config.headers.set("Authorization", `Bearer ${session.accessToken}`);
    return api(config);
  },
);
export async function logout() {
  invalidateSession();
  try {
    await sessionApi.post("/auth/logout");
  } finally {
    invalidateSession();
  }
}
export function errorMessage(error: unknown) {
  if (axios.isAxiosError<ApiError>(error))
    return (
      error.response?.data?.message ||
      "Không kết nối được máy chủ. Vui lòng thử lại."
    );
  return "Có lỗi xảy ra. Vui lòng thử lại.";
}
