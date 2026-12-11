// Site geometry: lot and building rectangles, street-side rotation, neighbor house.
// Local frame: street on -y, lot centered on the origin, feet.

export const LOT_SHAPES = { square: 1, wide: 1.5, long: 2 / 3 };
export const STREET_ROTATION = { S: 0, E: 90, N: 180, W: 270 };
export const HOUSE = { width: 30, depth: 40, height: 22 };

export function lotDims(lotArea, lotShape) {
  const r = LOT_SHAPES[lotShape];
  return { width: Math.sqrt(lotArea * r), depth: Math.sqrt(lotArea / r) };
}

export function maxFootprint(lotArea, lotShape, yard) {
  const { width, depth } = lotDims(lotArea, lotShape);
  return Math.max(0, width - 2 * yard) * Math.max(0, depth - 2 * yard);
}

export function buildingRect(lotArea, lotShape, yard, footprint) {
  const { width, depth } = lotDims(lotArea, lotShape);
  const W = Math.max(0, width - 2 * yard);
  const D = Math.max(0, depth - 2 * yard);
  const F = Math.min(Math.max(0, footprint), W * D);
  // At the largest footprint e is 0 in exact math; float noise can leave it a few ulps below zero.
  const e = Math.max(0, ((W + D) - Math.sqrt((W - D) ** 2 + 4 * F)) / 4);
  return { width: W - 2 * e, depth: D - 2 * e, e };
}

const TURNS = {
  S: ([x, y]) => [x, y],
  E: ([x, y]) => [-y, x],
  N: ([x, y]) => [-x, -y],
  W: ([x, y]) => [y, -x],
};

export function toWorld(pt, streetSide) {
  return TURNS[streetSide](pt);
}

export function housePlacement(lotDepth, houseDistance) {
  const ymin = lotDepth / 2 + houseDistance;
  return { xmin: -HOUSE.width / 2, xmax: HOUSE.width / 2, ymin, ymax: ymin + HOUSE.depth };
}
