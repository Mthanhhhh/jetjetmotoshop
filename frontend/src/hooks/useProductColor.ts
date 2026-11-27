import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import type { Product } from "../api/types";

export function useProductColor(product?: Product) {
  const [params, setParams] = useSearchParams();
  const colors = product?.colors || [];
  const code = params.get("mau");
  const selected = colors.find((color) => color.code === code) || colors[0];
  useEffect(() => {
    if (!product) return;
    if ((selected?.code ?? null) === code) return;
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (selected) next.set("mau", selected.code);
        else next.delete("mau");
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }, [code, selected, product, setParams]);
  return {
    selected,
    select: (colorCode: string) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set("mau", colorCode);
          return next;
        },
        { preventScrollReset: true },
      );
    },
  };
}
