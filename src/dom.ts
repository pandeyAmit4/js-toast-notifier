import type { Content, Corner } from "./index"

export function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
	const element = document.createElement(tag)
	element.className = className
	return element
}

/** Strings always go in as text, so a message can never add HTML to the page */
export function put(element: Element, content: Content | undefined) {
	element.replaceChildren(...(content == null || content === "" ? [] : [content]))
}

// Messages are read out from two regions, which are on the page before any toast is.
// Screen readers can miss a region that arrives together with its text
let regions: HTMLElement[] = []
export function prepare() {
	if (regions[0]?.isConnected || !document.body) return
	regions = ["polite", "assertive"].map((live) => {
		const region = make("div", "jtn-live")
		region.setAttribute("aria-live", live)
		document.body.append(region)
		return region
	})
}

export function announce(text: string, urgent: boolean) {
	prepare()
	const line = make("div", "")
	line.textContent = text
	regions[urgent ? 1 : 0].append(line)
	setTimeout(() => line.remove(), 5000)
}

/** The stack for a corner, shared by every notifier on the page */
export function stackFor(corner: Corner): HTMLElement {
	let stack = document.querySelector<HTMLElement>(`.jtn-stack[data-position="${corner}"]`)
	if (!stack) {
		stack = make("div", "jtn-stack")
		stack.dataset.position = corner
		stack.style.transition = "none" // Until arrange() has put it in its place
		document.body.append(stack)
	}
	return stack
}

// Stacks on the same edge can meet when the screen is narrow, whichever notifier made
// them. Move each one past any earlier stack that is in its way.
export function arrange() {
	for (const edge of ["top", "bottom"]) {
		const placed: { left: number; right: number; end: number }[] = []
		for (const stack of document.querySelectorAll<HTMLElement>(`.jtn-stack[data-position^="${edge}"]`)) {
			if (!stack.childElementCount) {
				stack.remove()
				continue
			}
			const { left, right, height } = stack.getBoundingClientRect()
			let shift = 0
			for (const other of placed) {
				if (left < other.right && right > other.left) shift = Math.max(shift, other.end + 8)
			}
			placed.push({ left, right, end: shift + height })
			stack.style.setProperty("--_shift", `${shift}px`)
			// A stack slides when a neighbor grows. A new one starts in its place, so it
			// never covers its neighbor on the way there
			if (stack.style.transition) {
				stack.getBoundingClientRect()
				stack.style.transition = ""
			}
		}
	}
}
