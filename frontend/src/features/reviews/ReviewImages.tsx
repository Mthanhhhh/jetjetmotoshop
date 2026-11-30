import { useState } from "react";
import { ImageUpload } from "../../components/ImageUpload";
import { Button } from "../../components/ui";
import { mediaUrl, useMediaUrls } from "../catalog/mediaUrls";
export function ReviewImages({ images }: { images: string[] }) {
  const urls = useMediaUrls((s) => s.urls);
  return (
    <div className="review-images">
      {images.map((url, n) => (
        <a
          key={url}
          href={mediaUrl(url, urls)}
          target="_blank"
          rel="noreferrer"
        >
          <img
            src={mediaUrl(url, urls)}
            alt={`Ảnh đánh giá ${n + 1}`}
            loading="lazy"
          />
        </a>
      ))}
    </div>
  );
}
export function ReviewImageEditor({
  productId,
  initial = [],
  disabled = false,
  onBusyChange,
}: {
  productId: number;
  initial?: string[];
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [images, setImages] = useState(initial);
  return (
    <div>
      <input name="images" type="hidden" value={JSON.stringify(images)} />
      <ReviewImages images={images} />
      {!disabled && (
        <>
          <div className="commerce-tabs">
            {images.map((url, n) => (
              <Button
                key={url}
                type="button"
                variant="ghost"
                onClick={() =>
                  setImages((list) => list.filter((x) => x !== url))
                }
              >
                Bỏ ảnh {n + 1}
              </Button>
            ))}
          </div>
          <ImageUpload
            endpoint={`/me/media/reviews/${productId}`}
            onBusyChange={onBusyChange}
            label="Thêm ảnh đánh giá (tối đa 5 ảnh)"
            max={5 - images.length}
            onUploaded={(image) =>
              setImages((list) =>
                Array.from(new Set([...list, image.url])).slice(0, 5),
              )
            }
          />
        </>
      )}
    </div>
  );
}
