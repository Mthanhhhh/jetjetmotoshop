import { useState } from "react";
import { api, errorMessage } from "../api/client";
export type UploadedImage = {
  id: number;
  url: string;
  publicId: string;
  width: number;
  height: number;
  bytes: number;
};
export function ImageUpload({
  endpoint,
  label,
  max = 1,
  onUploaded,
  onBusyChange,
}: {
  endpoint: string;
  label: string;
  max?: number;
  onUploaded: (image: UploadedImage) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="form-stack">
      <label>
        {label}
        <input
          type="file"
          accept="image/png,image/jpeg"
          multiple={max > 1}
          disabled={busy || max < 1}
          onChange={async (e) => {
            const files = Array.from(e.currentTarget.files || []);
            e.currentTarget.value = "";
            setError("");
            if (files.length > max) {
              setError(`Chọn tối đa ${max} ảnh mỗi lần.`);
              return;
            }
            setBusy(true);
            onBusyChange?.(true);
            try {
              for (const file of files) {
                if (file.size > 8 * 1024 * 1024)
                  throw new Error("Mỗi ảnh tối đa 8 MB");
                const body = new FormData();
                body.append("file", file);
                const image = (
                  await api.post<UploadedImage>(endpoint, body, {
                    timeout: 90000,
                  })
                ).data;
                onUploaded(image);
              }
            } catch (err) {
              setError(errorMessage(err));
            } finally {
              setBusy(false);
              onBusyChange?.(false);
            }
          }}
        />
      </label>
      <small>
        PNG / JPEG, tối đa 8 MB mỗi ảnh. Ảnh được tải lên Cloudinary.
      </small>
      {busy && <p role="status">Đang tải ảnh lên Cloudinary…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
