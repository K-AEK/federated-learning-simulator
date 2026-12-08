/**
 * Procedural traffic signs.
 *
 * Signs are drawn from geometry rather than loaded from a dataset, so the
 * simulator ships no images, needs no download and stays fully reproducible.
 */
import type { Rng } from './rng';

export const IMAGE_SIZE = 16;
export const IMAGE_PIXELS = IMAGE_SIZE * IMAGE_SIZE * 3;

export const SIGN_CLASSES = [
  'Stop',
  'Yield',
  'No entry',
  'Ahead only',
  'Turn left',
  'Turn right',
  'No parking',
  'Hazard',
] as const;

export const NUM_CLASSES = SIGN_CLASSES.length;

type Color = readonly [number, number, number];
type Segment = readonly [number, number, number, number];

const RED: Color = [0.78, 0.07, 0.15];
const BLUE: Color = [0.04, 0.36, 0.67];
const WHITE: Color = [0.97, 0.97, 0.95];
const BLACK: Color = [0.1, 0.1, 0.11];

/** STOP lettering as line segments, in sign coordinates. */
const STOP_LETTERS: readonly Segment[] = [
  // S
  [-0.42, -0.2, -0.64, -0.2], [-0.64, -0.2, -0.64, 0], [-0.64, 0, -0.42, 0],
  [-0.42, 0, -0.42, 0.2], [-0.42, 0.2, -0.64, 0.2],
  // T
  [-0.3, -0.2, -0.04, -0.2], [-0.17, -0.2, -0.17, 0.2],
  // O
  [0.08, -0.2, 0.3, -0.2], [0.3, -0.2, 0.3, 0.2], [0.3, 0.2, 0.08, 0.2], [0.08, 0.2, 0.08, -0.2],
  // P
  [0.43, 0.2, 0.43, -0.2], [0.43, -0.2, 0.64, -0.2], [0.64, -0.2, 0.64, 0.02], [0.64, 0.02, 0.43, 0.02],
];

function distanceToSegment(x: number, y: number, [ax, ay, bx, by]: Segment): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

/** Below 1 inside an upward equilateral triangle; the value grows linearly outwards. */
function triangle(x: number, y: number): number {
  const down = y - 0.14;
  return 1 + Math.max(down - 0.52, Math.abs(x) * 0.866 - down * 0.5 - 0.52);
}

function upArrow(x: number, y: number): boolean {
  const shaft = Math.abs(x) < 0.13 && y > -0.2 && y < 0.58;
  const head = y > -0.62 && y < -0.08 && Math.abs(x) < (y + 0.62) * 0.75;
  return shaft || head;
}

/** Colour of a sign at (x, y) in [-1, 1]², y pointing down, or null outside the sign. */
function signColor(classId: number, x: number, y: number): Color | null {
  const radius = Math.hypot(x, y);
  switch (classId) {
    case 0: {
      const octagon = Math.max(Math.abs(x), Math.abs(y), (Math.abs(x) + Math.abs(y)) * Math.SQRT1_2);
      if (octagon > 0.92) return null;
      if (octagon > 0.84) return WHITE;
      return STOP_LETTERS.some((s) => distanceToSegment(x, y, s) < 0.05) ? WHITE : RED;
    }
    case 1: {
      const edge = triangle(x, -y);
      if (edge > 1) return null;
      return edge > 0.82 ? RED : WHITE;
    }
    case 2:
      if (radius > 0.92) return null;
      return Math.abs(x) < 0.62 && Math.abs(y) < 0.16 ? WHITE : RED;
    case 3:
    case 4:
    case 5: {
      if (radius > 0.92) return null;
      if (radius > 0.86) return WHITE;
      const inArrow =
        classId === 3 ? upArrow(x, y) : classId === 4 ? upArrow(y, x) : upArrow(y, -x);
      return inArrow ? WHITE : BLUE;
    }
    case 6:
      if (radius > 0.92) return null;
      return radius > 0.72 || Math.abs(x - y) < 0.17 ? RED : BLUE;
    case 7: {
      const edge = triangle(x, y);
      if (edge > 1) return null;
      if (edge > 0.82) return RED;
      const stroke = Math.abs(x) < 0.075 && y > -0.36 && y < 0.14;
      const dot = Math.hypot(x, y - 0.32) < 0.095;
      return stroke || dot ? BLACK : WHITE;
    }
    default:
      throw new RangeError(`Unknown sign class ${classId}`);
  }
}

export interface SignPose {
  angle: number;
  scale: number;
  shiftX: number;
  shiftY: number;
  brightness: number;
  background: Color;
}

/** Render a sign as RGB values in [0, 1], row by row. */
export function renderSign(classId: number, pose: SignPose, size = IMAGE_SIZE): Float32Array {
  const SUPERSAMPLE = 3;
  const image = new Float32Array(size * size * 3);
  const cos = Math.cos(pose.angle) / pose.scale;
  const sin = Math.sin(pose.angle) / pose.scale;

  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const offset = (row * size + col) * 3;
      for (let s = 0; s < SUPERSAMPLE * SUPERSAMPLE; s++) {
        const subX = ((s % SUPERSAMPLE) + 0.5) / SUPERSAMPLE;
        const subY = (Math.floor(s / SUPERSAMPLE) + 0.5) / SUPERSAMPLE;
        const px = ((col + subX) / size) * 2 - 1 - pose.shiftX;
        const py = ((row + subY) / size) * 2 - 1 - pose.shiftY;
        const color = signColor(classId, px * cos + py * sin, py * cos - px * sin) ?? pose.background;
        for (let c = 0; c < 3; c++) {
          image[offset + c] += (color[c] * pose.brightness) / (SUPERSAMPLE * SUPERSAMPLE);
        }
      }
    }
  }
  return image;
}

/** A clean, front-facing sign for icons. */
export const ICON_POSE: SignPose = {
  angle: 0,
  scale: 1.05,
  shiftX: 0,
  shiftY: 0,
  brightness: 1,
  background: [1, 1, 1],
};

/** A sign as a vehicle camera might see it: tilted, off-centre, badly lit and grainy. */
export function randomSign(classId: number, rng: Rng): Float32Array {
  const gray = rng.range(0.15, 0.85);
  const image = renderSign(classId, {
    angle: rng.normal(0, 0.12),
    scale: rng.range(0.72, 0.98),
    shiftX: rng.range(-0.1, 0.1),
    shiftY: rng.range(-0.1, 0.1),
    brightness: rng.range(0.5, 1.1),
    background: [gray + rng.range(-0.12, 0.12), gray + rng.range(-0.08, 0.12), gray + rng.range(-0.12, 0.14)],
  });
  for (let i = 0; i < image.length; i++) {
    image[i] = Math.max(0, Math.min(1, image[i] + rng.normal(0, 0.06)));
  }
  return image;
}

export interface Dataset {
  images: Float32Array[];
  labels: number[];
}

/** A class-balanced dataset. */
export function createDataset(size: number, rng: Rng): Dataset {
  const labels = rng.shuffle(Array.from({ length: size }, (_, i) => i % NUM_CLASSES));
  return { images: labels.map((label) => randomSign(label, rng)), labels };
}

export function countClasses(labels: number[]): number[] {
  const counts = new Array<number>(NUM_CLASSES).fill(0);
  for (const label of labels) counts[label]++;
  return counts;
}
