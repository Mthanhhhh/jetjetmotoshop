import { useState, type RefObject } from "react";
import { ImageUpload } from "../../components/ImageUpload";
import type { ProductColor } from "../../api/types";
export function MediaUpload({
  form,
  colors = [],
  onBusyChange,
}: {
  form: RefObject<HTMLFormElement | null>;
  colors?: ProductColor[];
  onBusyChange?: (busy: boolean) => void;
}) {
  const [target, setTarget] = useState("thumbnail"),
    [last, setLast] = useState("");
  return (
    <section className="card form-stack">
      <h2>Tải ảnh lên Cloudinary</h2>
      <label>
        Gắn ảnh vào
        <select value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="thumbnail">Ảnh đại diện</option>
          <option value="gallery">Thư viện ảnh</option>
          {colors.map((c) => (
            <option key={c.code} value={`color:${c.code}`}>
              Ảnh màu / phiên bản · {c.name}
            </option>
          ))}
        </select>
      </label>
      <ImageUpload
        endpoint="/admin/media"
        onBusyChange={onBusyChange}
        label="Chọn ảnh sản phẩm"
        max={target === "gallery" ? 10 : 1}
        onUploaded={(image) => {
          const element = (name: string) =>
            form.current?.elements.namedItem(name) as
              HTMLInputElement | HTMLTextAreaElement | null;
          if (target === "thumbnail") {
            const field = element("thumbnailUrl");
            if (field) field.value = image.url;
          } else if (target === "gallery") {
            const field = element("gallery");
            if (field)
              field.value = Array.from(
                new Set([
                  ...field.value.split("\n").filter(Boolean),
                  image.url,
                ]),
              ).join("\n");
          } else {
            const field = element("colors");
            if (field) {
              const parsed = JSON.parse(field.value || "[]") as ProductColor[];
              const code = target.slice(6);
              if (!parsed.some((c) => c.code === code))
                throw new Error(
                  "Mã màu chưa có trong biểu mẫu; tải lại sản phẩm rồi thử lại",
                );
              field.value = JSON.stringify(
                parsed.map((c) =>
                  c.code === code
                    ? {
                        ...c,
                        image: image.url,
                        gallery: Array.from(
                          new Set([image.url, ...(c.gallery || [])]),
                        ),
                      }
                    : c,
                ),
                null,
                2,
              );
            }
          }
          setLast(image.url);
        }}
      />
      {last && (
        <>
          <img
            src={last}
            alt="Ảnh vừa tải lên Cloudinary"
            style={{ width: 180, height: 130, objectFit: "contain" }}
          />
          <p role="status">
            Đã gắn ảnh vào biểu mẫu. Bấm lưu sản phẩm để ghi nhận thay đổi.
          </p>
        </>
      )}
    </section>
  );
}
