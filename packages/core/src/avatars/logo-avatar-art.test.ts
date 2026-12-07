import { expect, it } from "vitest";
import { LOGO_BODY_PATH } from "./logo-avatar-art.js";

type Point = [number, number];
type Segment = [Point, Point, Point, Point];

it("keeps the body contour smooth through cubic joins and across its crown", () => {
  const numbers = (part: string) => [...part.matchAll(/-?\d+(?:\.\d+)?/g)].map(([n]) => Number(n));
  const point = (values: number[], offset = 0): Point => [
    values[offset] ?? NaN,
    values[offset + 1] ?? NaN,
  ];
  let start = point(numbers(LOGO_BODY_PATH.split("C")[0] ?? ""));
  const segments = [...LOGO_BODY_PATH.matchAll(/C([^CLHZ]+)/g)].map<Segment>(([, part]) => {
    const values = numbers(part ?? "");
    const points: Segment = [start, point(values), point(values, 2), point(values, 4)];
    start = points[3];
    return points;
  });
  expect(segments.length).toBeLessThanOrEqual(12);
  expect(segments.at(-1)?.[3]).toEqual(segments[0]?.[0]);
  for (const [index, segment] of segments.entries()) {
    for (const p of segment) expect(p.every(Number.isFinite)).toBe(true);
    // The contour is closed, so the last segment joins the first one too.
    const [, , c, d] = segments.at(index - 1)!;
    const [e, f] = segment;
    const incoming = [d[0] - c[0], d[1] - c[1]] as const;
    const outgoing = [f[0] - e[0], f[1] - e[1]] as const;
    const lengths = Math.hypot(...incoming) * Math.hypot(...outgoing);
    // Rounding path coordinates must not create visible kinks: the tangent keeps its direction.
    expect(Math.abs(incoming[0] * outgoing[1] - incoming[1] * outgoing[0]) / lengths).toBeLessThan(
      0.002,
    );
    expect(incoming[0] * outgoing[0] + incoming[1] * outgoing[1]).toBeGreaterThan(0);
  }
  const top = Math.min(...segments.flatMap(([a, , , d]) => [a[1], d[1]]));
  for (const [a, b, c, d] of segments)
    for (let step = 0; step <= 50; step++) {
      const t = step / 50;
      const y =
        (1 - t) ** 3 * a[1] +
        3 * (1 - t) ** 2 * t * b[1] +
        3 * (1 - t) * t ** 2 * c[1] +
        t ** 3 * d[1];
      if (y >= top + 12) continue;
      const velocity = (i: 0 | 1) =>
        3 * (1 - t) ** 2 * (b[i] - a[i]) +
        6 * (1 - t) * t * (c[i] - b[i]) +
        3 * t ** 2 * (d[i] - c[i]);
      const acceleration = (i: 0 | 1) =>
        6 * (1 - t) * (c[i] - 2 * b[i] + a[i]) + 6 * t * (d[i] - 2 * c[i] + b[i]);
      const curvature =
        (velocity(0) * acceleration(1) - velocity(1) * acceleration(0)) /
        Math.hypot(velocity(0), velocity(1)) ** 3;
      // The logo has a broad, convex dome rather than a pointed cap.
      expect(curvature).toBeGreaterThan(0);
      expect(curvature).toBeLessThan(0.08);
    }
});
