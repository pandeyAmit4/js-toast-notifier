import type { Droplet, Side } from "./index"

// The toast and its tip are drawn as one closed path. "u" runs along the edge that
// has the tip and "v" points out of the toast, so one set of shapes fits every side.
type Point = [u: number, v: number]

interface Shape {
	/** How far the tip reaches past the toast */
	tip: number
	/** Half of the droplet, from its tip out to a long edge that it flows into */
	spread: (width: number) => Point[]
	/** Half of the droplet where it takes over the whole of a short edge */
	nose: (width: number) => Point[]
	/** Loose drops past the tip: distance from the toast, and radius */
	beads?: Point[]
}

const DROP: Shape = {
	tip: 21,
	spread: (s) => [[2, 21], [3.4, 20], [4.8, 18.2], [6.8, 15.6], [8.7, 12.8], [11, 10], [15.5, 4.6], [s * 0.6, 0], [s, 0]],
	nose: (d) => [[1.8, 21], [3, 20.2], [4.2, 18.6], [7, 14.7], [10, 11.8], [14, 8.6], [20, 3.8], [d, -4], [d, -18]],
}

export const SHAPES: Record<Droplet, Shape> = {
	drop: DROP,
	solid: DROP,
	ring: DROP,
	teardrop: {
		tip: 25,
		spread: (s) => [[0.6, 16.5], [3.6, 14.6], [10.5, 9], [15.5, 5], [s * 0.6, 0], [s, 0]],
		nose: (d) => [[0.5, 17], [4, 15.4], [11, 10.2], [18, 5], [d, -3], [d, -18]],
	},
	bubbles: {
		tip: 12,
		spread: (s) => [[12, 12], [15, 0], [s, 0]],
		nose: (d) => [[15, 12], [d, 3], [d, -18]],
		beads: [[17.5, 3], [23.25, 1.75]],
	},
}

/** How far the skin reaches past the toast, to leave room for the tip. Matches .jtn-shadow */
export const BLEED = 32
const CURVE = 0.5523 // Bezier handle length for a quarter circle

export function outline(width: number, height: number, radius: number, shape: Shape, side?: Side, tip = 0): [path: string, beads: string] {
	const upright = side === "top" || side === "bottom"
	const length = upright ? width : height
	const depth = upright ? height : width
	const r = Math.min(radius, width / 2, height / 2)
	const at = ([u, v]: Point) =>
		side === "top" ? [width - u, height + v] : side === "bottom" ? [u, -v] : side === "left" ? [width + v, u] : [-v, height - u]
	const print = (...points: Point[]) =>
		points.map((point) => at(point).map((n) => +(n + BLEED).toFixed(2)).join(" ")).join(" ")
	const middle = !side ? length / 2 : side === "top" || side === "right" ? length - tip : tip

	const half = (sign: 1 | -1): Point[] => {
		if (!side) return [[middle, 0], [middle, 0], [middle, 0], [middle, 0]]
		const room = sign > 0 ? length - middle : middle
		const points = room - r >= 18 ? shape.spread(Math.min(32, room - r)) : shape.nose(room)
		return [[0, shape.tip] as Point, ...points].map(([u, v]) => [middle + sign * u, v])
	}
	const out = half(1)
	const back = half(-1).reverse()
	const k = r * (1 - CURVE)

	let path = `M${print(out[0])}C${print(...out.slice(1))}`
	// A nose already ends on the next edge, so that corner needs no curve
	if (out[out.length - 1][1] >= 0) path += `L${print([length - r, 0])}C${print([length - k, 0], [length, -k], [length, -r])}`
	path += `L${print([length, r - depth])}C${print([length, k - depth], [length - k, -depth], [length - r, -depth])}`
	path += `L${print([r, -depth])}C${print([k, -depth], [0, k - depth], [0, r - depth])}`
	if (back[0][1] >= 0) path += `L${print([0, -r])}C${print([0, -k], [k, 0], [r, 0])}`
	path += `L${print(back[0])}C${print(...back.slice(1))}Z`

	let beads = ""
	for (const [v, size] of (side && shape.beads) || []) {
		const c = size * CURVE
		beads += `M${print([middle, v + size])}C${print(
			[middle + c, v + size], [middle + size, v + c], [middle + size, v],
			[middle + size, v - c], [middle + c, v - size], [middle, v - size],
			[middle - c, v - size], [middle - size, v - c], [middle - size, v],
			[middle - size, v + c], [middle - c, v + size], [middle, v + size]
		)}Z`
	}
	return [path, beads]
}
