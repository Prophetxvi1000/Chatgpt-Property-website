import type { Coordinates } from "./listings";

export interface MapView {
  bounds: [west: number, south: number, east: number, north: number];
  center: Coordinates;
  zoom: number;
}

export function insideBounds([x, y]: Coordinates, [west, south, east, north]: MapView["bounds"]) {
  return x >= west && x <= east && y >= south && y <= north;
}

function cross(a: Coordinates, b: Coordinates, c: Coordinates) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function onSegment(point: Coordinates, a: Coordinates, b: Coordinates) {
  return Math.abs(cross(a, b, point)) < 1e-12
    && insideBounds(point, [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]);
}

export function insidePolygon(point: Coordinates, vertices: Coordinates[]) {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const a = vertices[j];
    const b = vertices[i];
    if (onSegment(point, a, b)) return true;
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

export function validPolygon(vertices: Coordinates[]) {
  if (vertices.length < 3 || new Set(vertices.map((point) => point.join(","))).size !== vertices.length) return false;
  let area = 0;
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    area += cross(vertices[0], a, b);
    for (let j = i + 2; j < vertices.length; j++) {
      if (i === 0 && j === vertices.length - 1) continue;
      const c = vertices[j];
      const d = vertices[(j + 1) % vertices.length];
      if ((cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0)
        || onSegment(c, a, b) || onSegment(d, a, b) || onSegment(a, c, d) || onSegment(b, c, d)) return false;
    }
  }
  return Math.abs(area) > 1e-12;
}
