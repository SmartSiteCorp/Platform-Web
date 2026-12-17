import { vi } from "vitest";

/** Small rasterizer for actual markerCanvas rectangles; no QR algorithm is mocked. */
export function installMarkerCanvas() {
  const images = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    const { width: canvasWidth, height: canvasHeight } = this;
    const pixels = new Uint8ClampedArray(canvasWidth * canvasHeight * 4).fill(255);
    images.set(this, pixels);
    const context: Partial<CanvasRenderingContext2D> = {
      canvas: this,
      fillStyle: "#ffffff",
      font: "",
      textAlign: "center",
      beginPath() {},
      closePath() {},
      arc() {},
      fill() {},
      fillText() {},
      fillRect(x: number, y: number, width: number, height: number) {
        const color = context.fillStyle === "#000000" ? 0 : 255;
        for (let py = Math.max(0, y); py < Math.min(canvasHeight, y + height); py++)
          for (let px = Math.max(0, x); px < Math.min(canvasWidth, x + width); px++) {
            const i = (py * canvasWidth + px) * 4;
            pixels[i] = pixels[i + 1] = pixels[i + 2] = color;
            pixels[i + 3] = 255;
          }
      },
    };
    return context as CanvasRenderingContext2D;
  });
  return (canvas: HTMLCanvasElement) => {
    const image = images.get(canvas);
    if (!image) throw new Error("Marker canvas not rasterized");
    return image;
  };
}
