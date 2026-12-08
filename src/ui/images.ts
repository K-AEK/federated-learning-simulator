/** Turn raw pixel and weight arrays into image URLs. */
import { ICON_POSE, IMAGE_PIXELS, IMAGE_SIZE, renderSign, SIGN_CLASSES } from '../core/signs';

type Pixel = (column: number, row: number) => ArrayLike<number>;

function drawToUrl(width: number, height: number, pixel: Pixel): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(width, height);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const [r, g, b] = Array.from(pixel(column, row));
      image.data.set([r * 255, g * 255, b * 255, 255], (row * width + column) * 4);
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

const cache = new WeakMap<Float32Array, string>();

function cached(key: Float32Array, create: () => string): string {
  let url = cache.get(key);
  if (!url) {
    url = create();
    cache.set(key, url);
  }
  return url;
}

/** A camera image. */
export function photoUrl(image: Float32Array): string {
  return cached(image, () =>
    drawToUrl(IMAGE_SIZE, IMAGE_SIZE, (column, row) => {
      const offset = (row * IMAGE_SIZE + column) * 3;
      return image.subarray(offset, offset + 3);
    }),
  );
}

const ICON_SIZE = 72;

/** One clean icon per sign class. */
export const SIGN_ICONS: readonly string[] = SIGN_CLASSES.map((_, classId) => {
  const icon = renderSign(classId, ICON_POSE, ICON_SIZE);
  return drawToUrl(ICON_SIZE, ICON_SIZE, (column, row) => {
    const offset = (row * ICON_SIZE + column) * 3;
    return icon.subarray(offset, offset + 3);
  });
});

/** What nine hidden units have learned, as a 3×3 mosaic. Plain grey means nothing yet. */
export function filtersUrl(filters: Float32Array): string {
  return cached(filters, () => {
    const peaks = Array.from({ length: 9 }, (_, f) =>
      filters.subarray(f * IMAGE_PIXELS, (f + 1) * IMAGE_PIXELS).reduce((max, w) => Math.max(max, Math.abs(w)), 1e-6),
    );
    return drawToUrl(IMAGE_SIZE * 3, IMAGE_SIZE * 3, (column, row) => {
      const filter = Math.floor(row / IMAGE_SIZE) * 3 + Math.floor(column / IMAGE_SIZE);
      const offset = filter * IMAGE_PIXELS + ((row % IMAGE_SIZE) * IMAGE_SIZE + (column % IMAGE_SIZE)) * 3;
      return [0, 1, 2].map((c) => 0.5 + (0.5 * filters[offset + c]) / peaks[filter]);
    });
  });
}
