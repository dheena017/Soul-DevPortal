// Small colour helpers shared by the renderer and sprites. All take/return #rrggbb.
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function parse(hex: string) {
  const p = parseInt(hex.slice(1, 7), 16);
  return [(p >> 16) & 255, (p >> 8) & 255, p & 255];
}
function hex(r: number, g: number, b: number) {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + ((1 << 24) | (c(r) << 16) | (c(g) << 8) | c(b)).toString(16).slice(1);
}

export function mix(a: string, b: string, t: number) {
  const pa = parse(a);
  const pb = parse(b);
  return hex(lerp(pa[0], pb[0], t), lerp(pa[1], pb[1], t), lerp(pa[2], pb[2], t));
}

/** amt in -1..1: negative darkens, positive lightens. */
export function shade(c: string, amt: number) {
  return amt < 0 ? mix(c, '#000000', -amt) : mix(c, '#ffffff', amt);
}

export function rgba(c: string, a: number) {
  const p = parse(c);
  return `rgba(${p[0]},${p[1]},${p[2]},${a})`;
}
