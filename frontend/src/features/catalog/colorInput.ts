import type { ProductColor } from "../../api/types";

export function parseColorInput(text: string): ProductColor[] {
  const value: unknown = JSON.parse(text || "[]");
  if (!Array.isArray(value) || value.length > 100)
    throw new Error("Màu sắc phải là mảng JSON tối đa 100 mục.");
  const input: unknown[] = value;
  const colors = input.map((raw): ProductColor => {
    if (!raw || typeof raw !== "object")
      throw new Error("Mỗi màu cần name, code, hex, image và gallery.");
    const c = raw as Record<string, unknown>;
    if (
      typeof c.name !== "string" ||
      !c.name.trim() ||
      c.name.length > 80 ||
      typeof c.code !== "string" ||
      !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(c.code)
    )
      throw new Error(
        "Tên màu tối đa 80 ký tự; code dùng chữ thường, số, gạch nối/gạch dưới, tối đa 40 ký tự.",
      );
    if (
      c.hex != null &&
      (typeof c.hex !== "string" || !/^#[0-9a-fA-F]{6}$/.test(c.hex))
    )
      throw new Error("hex màu cần dạng #RRGGBB hoặc null.");
    const validUrl = (url: unknown): url is string =>
      typeof url === "string" &&
      url.length <= 1000 &&
      /^(https?:\/\/|\/(?!\/))/.test(url);
    if (c.image != null && c.image !== "" && !validUrl(c.image))
      throw new Error("Ảnh màu cần URL http(s) hoặc đường dẫn / nội bộ.");
    const gallery: unknown = c.gallery ?? [];
    if (
      !Array.isArray(gallery) ||
      gallery.length > 20 ||
      !gallery.every(validUrl)
    )
      throw new Error("gallery màu cần mảng tối đa 20 URL ảnh.");
    return {
      name: c.name,
      code: c.code,
      hex: (c.hex as string | null) ?? null,
      image: (c.image as string | null) || null,
      gallery,
    };
  });
  if (new Set(colors.map((c) => c.code)).size !== colors.length)
    throw new Error("Mã màu không được trùng.");
  return colors;
}
