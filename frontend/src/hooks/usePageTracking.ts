import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { track } from "../features/tracking/tracker";
export function usePageTracking() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    const record = () => {
      track("PAGE_VIEW");
      const p = new URLSearchParams(search);
      if (pathname === "/tim-kiem" && p.get("q"))
        track("SEARCH", {
          keyword: p.get("q")!.slice(0, 200),
          source: "search",
        });
      if ((pathname === "/xe-may" || pathname === "/phu-kien") && search)
        track("FILTER", {
          brandId: Number(p.get("brandId")) || undefined,
          categoryId: Number(p.get("categoryId")) || undefined,
        });
    };
    const timer = setTimeout(record, 500);
    window.addEventListener("motoshop:consent", record);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("motoshop:consent", record);
    };
  }, [pathname, search]);
}
