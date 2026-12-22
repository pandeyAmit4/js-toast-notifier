import type { Content, Corner, Droplet, Side, Toast, ToastOptions, ToastType } from "./index"
import { BLEED, SHAPES, outline } from "./outline"
import { announce, arrange, make, put, stackFor } from "./dom"

const ICONS: Record<ToastType, string> = {
	success: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
	error: '<path d="M7 7l10 10M17 7L7 17"/>',
	warning: '<path d="M12 5v9M12 18.5v.01"/>',
	info: '<path d="M12 11v8M12 5.5v.01"/>',
	neutral: '<path d="M6 12h12"/>',
	loading: '<path d="M5.5 12h.01M12 12h.01M18.5 12h.01"/>',
}
const CLOSE =
	'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'

const SIDES: Side[] = ["top", "bottom", "right", "left"]
const OPPOSITE: Record<Side, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" }
const GAP = 26 // Room for the droplet between the toast and the anchor
const MARGIN = 8 // Closest an anchored toast gets to the edge of the screen
const TIP_INSET = 26 // Closest the droplet gets to the toast's corners
const FADE = 56 // Height of the soft edge on flat liquid
const SWIPE = 70 // How far a swipe has to go to close a toast

const DEFAULTS = {
	type: "neutral" as ToastType,
	timeout: 5000,
	droplet: "drop" as Droplet,
	glossy: true,
	closeButton: true,
	closeLabel: "Dismiss",
	pauseOnHover: true,
}

export type Own = ToastOptions & { title: Content }

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)))
const isSide = (value: unknown): value is Side => SIDES.includes(value as Side)
const toCorner = (value?: string) =>
	value === "top" || value === "bottom"
		? (`${value}-center` as Corner)
		: /^(top|bottom)-(left|center|right)$/.test(value || "")
			? (value as Corner)
			: undefined

interface Notifier {
	options: ToastOptions
	/** Called when the toast has left the page, or the queue */
	left(toast: ToastView): void
}

export class ToastView implements Toast {
	readonly element: HTMLElement
	state: "waiting" | "open" | "closing" | "gone" = "waiting"
	private options!: typeof DEFAULTS & Own
	private anchor?: Element | null
	private skin = make("div", "jtn-shadow")
	private drop = make("div", "jtn-drop")
	private body = make("div", "jtn-body")
	private titleLine = make("div", "jtn-title")
	private descLine = make("div", "jtn-desc")
	private action = make("button", "jtn-action")
	private closer = make("button", "jtn-close")
	private paused = new Set<string>()
	private resized?: ResizeObserver
	private path = ""
	private from?: EventTarget | null

	constructor(
		private notifier: Notifier,
		private own: Own
	) {
		const root = (this.element = make("div", "jtn-toast"))
		this.skin.setAttribute("aria-hidden", "true")
		this.drop.setAttribute("aria-hidden", "true")
		this.action.type = this.closer.type = "button"
		this.closer.innerHTML = CLOSE
		this.body.append(this.titleLine, this.descLine)
		root.append(this.skin, this.drop, this.body, this.action, this.closer)
		this.set(own)

		this.closer.onclick = () => this.close()
		this.action.onclick = () => {
			const { action } = this.options
			this.close()
			action?.onClick?.()
		}
		// The liquid is the timer: the toast closes when it has drained
		root.addEventListener("animationend", (e) => {
			if (e.animationName.startsWith("jtn-time")) this.close()
		})
		// A tap leaves touch screens in a "hovering" state, so only a real pointer counts
		root.addEventListener("pointerenter", (e) => {
			if (e.pointerType !== "touch" && this.options.pauseOnHover) this.pause("hover", true)
		})
		root.addEventListener("pointerleave", () => this.pause("hover", false))
		root.addEventListener("focusin", (e) => {
			if (!root.contains(e.relatedTarget as Node | null)) this.from = e.relatedTarget
			this.pause("focus", true)
		})
		root.addEventListener("focusout", (e) => this.pause("focus", root.contains(e.relatedTarget as Node | null)))
		this.swipe()
	}

	get id() {
		return this.own.id
	}

	get stacked() {
		return !this.anchor
	}

	/** Whether this toast needs a place in a stack. Asked before it is on the page */
	get needsPlace() {
		return !this.findAnchor()
	}

	/** Replaces every option, as if the toast had been shown with these */
	set(own: Own) {
		this.own = own
		// An option set to undefined means its default
		const given = (options: object) => Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined))
		this.options = { ...DEFAULTS, title: own.title, ...given(this.notifier.options), ...given(own) }
		if (!(this.options.type in ICONS)) this.options.type = "neutral"
		if (!(this.options.droplet in SHAPES)) this.options.droplet = "drop"
		this.render()
		if (this.state === "open") this.place()
	}

	update(changes: Partial<Own>) {
		if (this.state === "waiting" || this.state === "open") this.set({ ...this.own, ...changes })
	}

	private render() {
		const { element: root, options, drop, body, action } = this
		const { type, droplet, color, icon, title, description, closeLabel } = options
		root.className = `jtn-toast ${options.className || ""}`.trim()
		root.dataset.type = type
		root.toggleAttribute("data-flat", !options.glossy)
		if (color) root.style.setProperty("--_c", color)
		else root.style.removeProperty("--_c")

		if (root.dataset.drop !== droplet) {
			root.dataset.drop = droplet
			this.path = ""
			this.skin.innerHTML =
				'<div class="jtn-skin"><div class="jtn-liquid"><div class="jtn-level"></div>' +
				(droplet === "bubbles" ? '<div class="jtn-fizz"><i></i><i></i><i></i><i></i></div>' : "") +
				'</div><svg class="jtn-edge"><path/>' +
				(droplet === "bubbles" ? '<path class="jtn-beads"/>' : "") +
				(droplet === "ring" ? '<path class="jtn-time" pathLength="1"/>' : "") +
				"</svg></div>"
		}

		if (icon) {
			const custom = make("span", "jtn-icon")
			put(custom, icon)
			drop.replaceChildren(custom)
		} else drop.innerHTML = `<svg class="jtn-icon" viewBox="0 0 24 24">${ICONS[type]}</svg>`

		put(this.titleLine, title)
		put(this.descLine, description)
		this.descLine.hidden = !description
		this.closer.hidden = !options.closeButton
		this.closer.setAttribute("aria-label", closeLabel)
		action.hidden = !options.action
		action.textContent = options.action?.label ?? ""
		// With a description, the action sits under the text so neither gets squeezed.
		// Moving it drops keyboard focus, so only move it when it has to
		const parent = description ? body : root
		if (action.parentElement !== parent) {
			const focused = document.activeElement === action
			if (description) body.append(action)
			else this.closer.before(action)
			if (focused) action.focus()
		}
	}

	private findAnchor() {
		const { anchor } = this.options
		const element = typeof anchor === "function" ? anchor() : anchor
		return element?.isConnected ? element : null
	}

	/** Puts the toast on the page, or moves it, and starts its timer from the beginning */
	place() {
		const { element: root, options, notifier } = this
		this.anchor = this.findAnchor()
		if (this.anchor) {
			if (root.parentElement !== document.body) document.body.append(root)
		} else {
			delete root.dataset.side
			const corner = toCorner(options.position) || toCorner(notifier.options.position) || "bottom-right"
			const stack = stackFor(corner)
			// The newest toast is always nearest the edge
			if (root.parentElement !== stack) stack[corner.startsWith("top") ? "prepend" : "append"](root)
		}

		root.removeAttribute("data-timed")
		this.path = ""
		this.follow()
		if (this.anchor) arrange() // It may have left a stack
		if (this.state === "waiting") {
			this.state = "open"
			root.dataset.state = "open"
			root.dispatchEvent(new CustomEvent("toastOpened", { bubbles: true, detail: { toast: this } }))
		}
		root.style.setProperty("--_timeout", `${options.timeout}ms`)
		root.toggleAttribute("data-timed", options.type !== "loading" && options.timeout > 0)
		this.pause("hidden", document.hidden)

		// The outline is drawn to size, so draw it again when the text, font or anchor changes
		this.resized?.disconnect()
		this.resized = new ResizeObserver(() => (root.isConnected ? this.follow() : this.remove()))
		this.resized.observe(root)
		if (this.anchor) this.resized.observe(this.anchor)

		announce(
			[this.titleLine, this.descLine].map((line) => line.textContent).filter(Boolean).join(". "),
			options.type === "error"
		)
	}

	pause(reason: string, on: boolean) {
		this.paused[on ? "add" : "delete"](reason)
		this.element.toggleAttribute("data-paused", this.paused.size > 0)
	}

	close() {
		const { element: root } = this
		if (this.state === "waiting") return this.remove()
		if (this.state !== "open") return
		this.state = "closing"
		// Give focus back to where it was, rather than losing it with the button
		if (root.contains(document.activeElement)) (this.from as HTMLElement | null)?.focus?.({ preventScroll: true })
		root.dataset.state = "closing"
		root.dispatchEvent(new CustomEvent("toastClosed", { bubbles: true, detail: { toast: this } }))
		setTimeout(() => this.remove(), 180)
	}

	remove() {
		if (this.state === "gone") return
		const shown = this.state !== "waiting"
		this.state = "gone"
		this.resized?.disconnect()
		this.element.remove()
		if (shown) arrange()
		this.notifier.left(this)
	}

	/** Keeps an anchored toast beside its anchor, and the outline drawn to size */
	follow() {
		const { element: root, anchor } = this
		if (!anchor) {
			this.draw()
			return arrange()
		}
		const a = anchor.getBoundingClientRect()
		// Stay put if the anchor has gone, instead of jumping to the corner of the page
		if (root.dataset.side && !a.width && !a.height) return
		const viewWidth = document.documentElement.clientWidth
		const viewHeight = innerHeight
		const room = { top: a.top, bottom: viewHeight - a.bottom, left: a.left, right: viewWidth - a.right }
		const needs = (side: Side) => {
			root.dataset.side = side // Padding depends on the side, so measure with it set
			return (side === "top" || side === "bottom" ? root.offsetHeight : root.offsetWidth) + GAP + MARGIN
		}
		const wanted = [this.options.position, this.notifier.options.position].find(isSide) || "top"
		const side =
			[wanted, OPPOSITE[wanted], ...SIDES].find((name) => room[name] >= needs(name)) || (room.top > room.bottom ? "top" : "bottom")
		root.dataset.side = side

		const width = root.offsetWidth
		const height = root.offsetHeight
		const centerX = a.left + a.width / 2
		const centerY = a.top + a.height / 2
		let x, y, tip, originX, originY
		if (side === "top" || side === "bottom") {
			x = clamp(centerX - width / 2, MARGIN, viewWidth - width - MARGIN)
			y = side === "top" ? a.top - GAP - height : a.bottom + GAP
			tip = originX = clamp(centerX - x, TIP_INSET, width - TIP_INSET)
			originY = side === "top" ? height + GAP : -GAP
		} else {
			y = clamp(centerY - height / 2, MARGIN, viewHeight - height - MARGIN)
			x = side === "left" ? a.left - GAP - width : a.right + GAP
			tip = originY = height < TIP_INSET * 2 ? height / 2 : clamp(centerY - y, TIP_INSET, height - TIP_INSET)
			originX = side === "left" ? width + GAP : -GAP
		}
		root.style.left = `${x}px`
		root.style.top = `${y}px`
		this.measure({ "--_tip": tip, "--_ox": originX, "--_oy": originY })
		this.draw(side, tip)
	}

	private measure(values: Record<string, number>) {
		for (const name in values) this.element.style.setProperty(name, `${+values[name].toFixed(1)}px`)
	}

	private draw(side?: Side, tip?: number) {
		const { element: root, drop, skin } = this
		const { droplet, glossy } = this.options
		const width = root.offsetWidth
		const height = root.offsetHeight
		const shape = SHAPES[droplet]
		const { borderTopLeftRadius, direction } = getComputedStyle(root)
		const [path, beads] = outline(width, height, parseFloat(borderTopLeftRadius) || 0, shape, side, tip)
		if (path === this.path) return
		this.path = path
		skin.querySelectorAll(".jtn-edge path").forEach((line) => line.setAttribute("d", line.matches(".jtn-beads") ? beads : path))

		// The icon's center, and where the liquid's surface is when full and empty
		const x = drop.offsetLeft + 16
		const y = drop.offsetTop + 16
		let full = side === "bottom" ? -11 : side ? y - 9 : height * 0.26
		let empty = side === "top" ? height + shape.tip + 2 : side ? y + 22 : height + 2
		if (!glossy) {
			// The whole toast fills, and the fade above the liquid has to drain away too
			full = height * 0.6
			empty = height + FADE + (side === "top" ? shape.tip : 0)
		}
		this.measure({
			"--_x": x + BLEED,
			"--_y": y + BLEED,
			"--_pool": (side === "bottom" ? y - 9 : y + 9) + BLEED,
			"--_full": full + BLEED,
			"--_empty": empty + BLEED,
		})
		// The two empty corners keep the clip's bounds clear of the shape. Without them, Chrome
		// lets a line of liquid through along the edge at screen scales like 150%
		const corners = `M0 0h0M${width + BLEED * 2} ${height + BLEED * 2}h0`
		root.style.setProperty("--_outline", `path("${path}${beads}${corners}")`)
		root.style.setProperty("--_away", direction === "rtl" ? "left" : "right")
	}

	/** Swipe sideways to close, on touch screens */
	private swipe() {
		const { element: root } = this
		let start: PointerEvent | undefined
		let moved = 0
		root.addEventListener("pointerdown", (e) => {
			if (e.pointerType !== "touch" || !e.isPrimary) return
			start = e
			moved = 0
		})
		root.addEventListener("pointermove", (e) => {
			if (!start || e.pointerId !== start.pointerId) return
			moved = e.clientX - start.clientX
			// A finger always wobbles a little, so leave taps on the buttons alone
			if (Math.abs(moved) < 8 && !root.hasAttribute("data-swiping")) return
			if (!root.hasAttribute("data-swiping")) {
				root.toggleAttribute("data-swiping", true)
				root.setPointerCapture(e.pointerId)
				this.pause("swipe", true)
			}
			root.style.translate = `${moved}px`
		})
		const end = (e: PointerEvent) => {
			if (!start || e.pointerId !== start.pointerId) return
			start = undefined
			if (!root.hasAttribute("data-swiping")) return
			root.removeAttribute("data-swiping")
			this.pause("swipe", false)
			if (e.type === "pointerup" && Math.abs(moved) >= SWIPE) {
				root.style.translate = `${moved * 2}px`
				this.close()
			} else root.style.translate = ""
		}
		root.addEventListener("pointerup", end)
		root.addEventListener("pointercancel", end)
	}
}
