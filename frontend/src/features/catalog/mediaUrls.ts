import { create } from "zustand";
import { api } from "../../api/client";

export const useMediaUrls = create<{ urls: Record<string, string> }>(() => ({
  urls: {},
}));
export async function loadMediaUrls() {
  const { data } = await api.get<Record<string, string>>("/media/urls");
  useMediaUrls.setState({ urls: data });
}
export function mediaUrl(url: string, urls: Record<string, string>) {
  return urls[url] || url;
}
