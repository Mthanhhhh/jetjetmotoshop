import { useEffect, useRef } from "react";
import { track } from "../features/tracking/tracker";
import { trackingConsent } from "../features/tracking/identity";
const seen = new Set<string>();
export function useTrackImpression(
  productId: number,
  source?: "reco:home" | "reco:product",
  turn?: string,
) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!source || !turn || !ref.current) return;
    const key = `${turn}:${productId}`;
    let visible = false,
      timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      clearTimeout(timer);
      timer = undefined;
    };
    const sync = () => {
      stop();
      if (
        visible &&
        trackingConsent() &&
        document.visibilityState === "visible" &&
        !seen.has(key)
      )
        timer = setTimeout(() => {
          if (!trackingConsent() || document.visibilityState !== "visible")
            return;
          seen.add(key);
          if (seen.size > 1000) seen.delete(seen.values().next().value!);
          track("RECO_IMPRESSION", { productId, source });
        }, 1000);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries.some(
          (e) => e.isIntersecting && e.intersectionRatio >= 0.5,
        );
        sync();
      },
      { threshold: [0, 0.5, 1] },
    );
    observer.observe(ref.current);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("motoshop:consent", sync);
    return () => {
      stop();
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("motoshop:consent", sync);
    };
  }, [productId, source, turn]);
  return ref;
}
