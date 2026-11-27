import { useEffect } from "react";
import { trackingConsent } from "../features/tracking/identity";
import {
  trackProduct,
  flushTrackingBeacon,
} from "../features/tracking/tracker";
export function useTrackProductView(productId?: number, colorCode?: string) {
  useEffect(() => {
    if (!productId) return;
    const page = window.location.pathname;
    let elapsed = 0,
      since: number | null = null;
    const stop = () => {
      if (since !== null) {
        elapsed += Date.now() - since;
        since = null;
      }
    };
    const sync = () => {
      stop();
      if (trackingConsent() && document.visibilityState === "visible") {
        since = Date.now();
        trackProduct(productId, undefined, undefined, colorCode);
      } else if (!trackingConsent()) elapsed = 0;
    };
    const flush = () => {
      stop();
      if (trackingConsent() && elapsed >= 1000)
        trackProduct(productId, elapsed, page, colorCode);
      elapsed = 0;
    };
    const departing = () => {
      flush();
      flushTrackingBeacon();
    };
    const visibility = () => {
      if (document.visibilityState === "hidden") departing();
      else sync();
    };
    sync();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", departing);
    window.addEventListener("motoshop:consent", sync);
    return () => {
      flush();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", departing);
      window.removeEventListener("motoshop:consent", sync);
    };
  }, [productId, colorCode]);
}
