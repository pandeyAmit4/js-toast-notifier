import { prepare } from "./dom"
import { ToastView } from "./toast"

export type ToastType = "success" | "error" | "warning" | "info" | "loading" | "neutral"
export type Droplet = "drop" | "teardrop" | "solid" | "ring" | "bubbles"
/** Where a stack of toasts sits on the screen */
export type Corner = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right"
/** Which side of its anchor a toast sits on */
export type Side = "top" | "right" | "bottom" | "left"
/** Text, or an element you have built yourself. Strings are never treated as HTML */
export type Content = string | Element

export interface ToastAction {
	label: string
	/** Runs after the toast closes */
	onClick?: () => void
}

export interface ToastOptions {
	/** Default: `'neutral'` */
	type?: ToastType
	/** A second line, under the message */
	description?: Content
	/** The element to attach to, or a function that returns it */
	anchor?: Element | null | (() => Element | null | undefined)
	/** A corner of the screen, or with an anchor, the side to use when there is room. Default: `'bottom-right'`, or `'top'` with an anchor */
	position?: Corner | Side
	/** Milliseconds before it closes. `0` keeps it open. Default: `5000` */
	timeout?: number
	/** One button beside or under the message */
	action?: ToastAction
	/** The droplet's style. Default: `'drop'` */
	droplet?: Droplet
	/** Waves, and liquid that pools at one end. `false` gives still, even color. Default: `true` */
	glossy?: boolean
	/** Any CSS color. The liquid, tint and icon are mixed from it */
	color?: string
	/** Replaces the type's icon: text such as an emoji, or an element */
	icon?: Content
	/** Class names for the toast */
	className?: string
	/** Default: `true` */
	closeButton?: boolean
	/** What screen readers call the close button. Default: `'Dismiss'` */
	closeLabel?: string
	/** Stop the timer while the pointer is over the toast. Default: `true` */
	pauseOnHover?: boolean
	/** Showing a toast with the id of one that is already open changes that one instead */
	id?: string
}

/** Defaults for every toast from one notifier */
export interface NotifierOptions extends Omit<ToastOptions, "id" | "description" | "anchor"> {
	/** Most toasts in the corners at once. The rest wait. `0` removes the limit. Default: `5` */
	max?: number
}

/** A toast you have shown */
export interface Toast {
	/** Its element. Not available when rendering on a server */
	readonly element: HTMLElement
	readonly id: string | undefined
	/** Changes the toast in place, and starts its timer again. `title` is the message */
	update(changes: ToastOptions & { title?: Content }): void
	close(): void
}

export interface PromiseMessages<T> {
	loading: Content
	/** Without this, the toast closes when the promise succeeds */
	success?: Content | ((value: T) => Content)
	/** Without this, the toast closes when the promise fails */
	error?: Content | ((reason: unknown) => Content)
}

/** The detail of the `toastOpened` and `toastClosed` events */
export interface ToastEventDetail {
	toast: Toast
}

declare global {
	interface DocumentEventMap {
		toastOpened: CustomEvent<ToastEventDetail>
		toastClosed: CustomEvent<ToastEventDetail>
	}
	interface HTMLElementEventMap {
		toastOpened: CustomEvent<ToastEventDetail>
		toastClosed: CustomEvent<ToastEventDetail>
	}
}

const onServer = typeof document === "undefined"

export class ToastNotifier {
	private options: NotifierOptions
	private open = new Set<ToastView>()
	private queue: ToastView[] = []
	private listening?: AbortController
	private lives = 0

	constructor(options: NotifierOptions = {}) {
		this.options = options
		if (!onServer) prepare()
	}

	/** Shows a toast. If `max` are already open, it waits for one to close */
	show(message: Content, options: ToastOptions = {}): Toast {
		if (onServer) return { element: undefined as unknown as HTMLElement, id: options.id, update() {}, close() {} }
		const own = { ...options, title: message }
		const same = options.id && [...this.open, ...this.queue].find((toast) => toast.id === options.id && toast.state !== "closing")
		if (same) {
			same.set(own)
			return same
		}
		const toast = new ToastView({ options: this.options, left: (view) => this.left(view) }, own)
		if (toast.needsPlace && this.isFull()) this.queue.push(toast)
		else this.mount(toast)
		return toast
	}

	success(message: Content, options?: ToastOptions): Toast {
		return this.show(message, { ...options, type: "success" })
	}

	error(message: Content, options?: ToastOptions): Toast {
		return this.show(message, { ...options, type: "error" })
	}

	warning(message: Content, options?: ToastOptions): Toast {
		return this.show(message, { ...options, type: "warning" })
	}

	info(message: Content, options?: ToastOptions): Toast {
		return this.show(message, { ...options, type: "info" })
	}

	/** Shows a toast that stays open until you `update()` or `close()` it */
	loading(message: Content, options?: ToastOptions): Toast {
		return this.show(message, { ...options, type: "loading" })
	}

	/**
	 * Shows a loading toast that turns into the promise's result.
	 * Returns the promise you gave it, so you can still wait for it and handle its errors.
	 */
	promise<T>(task: Promise<T> | (() => Promise<T>), messages: PromiseMessages<T>, options?: ToastOptions): Promise<T> {
		const toast = this.loading(messages.loading, options)
		const { lives } = this
		const settle = <V>(type: ToastType, message: Content | ((value: V) => Content) | undefined, value: V) => {
			if (lives !== this.lives) return // destroy() ran in the meantime
			const title = typeof message === "function" ? message(value) : message
			if (title == null) return toast.close()
			// If someone closed the loading toast, they still get to know how it went
			const closed = toast instanceof ToastView && /closing|gone/.test(toast.state)
			if (closed) this.show(title, { ...options, type })
			else toast.update({ type, title })
		}
		const promise = typeof task === "function" ? task() : task
		promise.then(
			(value) => settle("success", messages.success, value),
			(reason) => settle("error", messages.error, reason)
		)
		return promise
	}

	/** Closes a toast. Takes what `show()` returned, or the toast's `id` */
	hide(toast: Toast | string | null | undefined): void {
		if (typeof toast === "string") [...this.open, ...this.queue].filter(({ id }) => id === toast).forEach((view) => view.close())
		else toast?.close()
	}

	/** Removes all of this notifier's toasts at once, waiting ones too */
	destroy(): void {
		this.lives++
		for (const toast of [...this.queue.splice(0), ...this.open]) toast.remove()
	}

	// Anchored toasts sit next to their element, so they don't take a place in a stack
	private isFull() {
		const { max = 5 } = this.options
		return max > 0 && [...this.open].filter((toast) => toast.stacked).length >= max
	}

	private mount(toast: ToastView) {
		this.open.add(toast)
		this.listen()
		toast.place()
	}

	private left(toast: ToastView) {
		this.open.delete(toast)
		this.queue = this.queue.filter((waiting) => waiting !== toast)
		while (this.queue.length && !this.isFull()) this.mount(this.queue.shift()!)
		if (!this.open.size) {
			this.listening?.abort()
			this.listening = undefined
		}
	}

	// Only listens to the page while there is a toast on it
	private listen() {
		if (this.listening) return
		this.listening = new AbortController()
		const { signal } = this.listening
		const each = (run: (toast: ToastView) => void) => () => this.open.forEach(run)
		addEventListener("resize", each((toast) => toast.follow()), { signal })
		// Capturing hears every scrolling element, so toasts follow anchors inside them too
		addEventListener("scroll", each((toast) => toast.stacked || toast.follow()), { signal, capture: true, passive: true })
		document.addEventListener("visibilitychange", each((toast) => toast.pause("hidden", document.hidden)), { signal })
		document.addEventListener("keydown", (e) => { if (e.key === "Escape") this.open.forEach((toast) => toast.close()) }, { signal })
	}
}

export default ToastNotifier
