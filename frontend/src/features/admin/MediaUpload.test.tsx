// @vitest-environment jsdom
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { api } from "../../api/client";
import { MediaUpload } from "./MediaUpload";
let root: Root, container: HTMLDivElement, form: HTMLFormElement;
beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  form = document.createElement("form");
  form.innerHTML =
    '<input name="thumbnailUrl"><textarea name="gallery"></textarea><textarea name="colors">[{"code":"red","name":"Đỏ","gallery":[]}]</textarea>';
  document.body.append(container, form);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  form.remove();
  vi.restoreAllMocks();
});
async function upload() {
  const file = new File(["image bytes"], "motorcycle.png", {
    type: "image/png",
  });
  const input =
    container.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
it("places Cloudinary's returned URL into the thumbnail field without manual copying", async () => {
  vi.spyOn(api, "post").mockResolvedValue({
    data: {
      id: 1,
      url: "https://res.cloudinary.com/demo/image/upload/photo.png",
      publicId: "shop/photo",
    },
  });
  await act(async () => root.render(<MediaUpload form={{ current: form }} />));
  await upload();
  expect(
    (form.elements.namedItem("thumbnailUrl") as HTMLInputElement).value,
  ).toBe("https://res.cloudinary.com/demo/image/upload/photo.png");
  expect(container.textContent).toContain("Bấm lưu sản phẩm");
});
it("attaches an uploaded photo to the selected color while preserving its stable code", async () => {
  vi.spyOn(api, "post").mockResolvedValue({
    data: {
      id: 2,
      url: "https://res.cloudinary.com/demo/image/upload/red.png",
      publicId: "shop/red",
    },
  });
  await act(async () =>
    root.render(
      <MediaUpload
        form={{ current: form }}
        colors={[
          { name: "Đỏ", code: "red", hex: null, image: null, gallery: [] },
        ]}
      />,
    ),
  );
  const select = container.querySelector("select")!;
  await act(async () => {
    select.value = "color:red";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await upload();
  const colors = JSON.parse(
    (form.elements.namedItem("colors") as HTMLTextAreaElement).value,
  );
  expect(colors[0].code).toBe("red");
  expect(colors[0].image).toBe(
    "https://res.cloudinary.com/demo/image/upload/red.png",
  );
  expect(colors[0].gallery).toContain(colors[0].image);
});
