import { create } from "zustand";
import type { User, TokenResponse } from "../api/types";
interface AuthState {
  accessToken: string | null;
  user: User | null;
  ready: boolean;
  setSession: (value: TokenResponse) => void;
  clear: () => void;
  finish: () => void;
}
// Không dùng persist: token chỉ tồn tại trong bộ nhớ của tab.
export const useAuth = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  ready: false,
  setSession: (v) =>
    set({ accessToken: v.accessToken, user: v.user, ready: true }),
  clear: () => set({ accessToken: null, user: null, ready: true }),
  finish: () => set({ ready: true }),
}));
