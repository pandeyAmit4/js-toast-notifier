import { test, expect } from "@playwright/test"
import { readFileSync } from "node:fs"

const dist = (file) => readFileSync(new URL(`../dist/${file}`, import.meta.url), "utf8")
const script = dist("index.umd.js")
const css = dist("index.css")

// Tests run against the built bundle, the same files people install
async function load(page) {
	await page.goto("about:blank")
	await page.setContent(
		`<!doctype html><html lang="en"><body>
			<input id="field">
			<button id="anchor" style="position:fixed;left:590px;top:380px;width:100px;height:40px">Anchor</button>
		</body></html>`
	)
	await page.addStyleTag({ content: css })
	await page.addScriptTag({ content: script })
	await page.evaluate(() => {
		window.wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
		window.toasts = () => [...document.querySelectorAll(".toast")]
	})
}

test.beforeEach(async ({ page }) => load(page))

test.describe("showing", () => {
	test("shows each type with its message", async ({ page }) => {
		await page.evaluate(() => {
			const t = new ToastNotifier({ timeout: 0 })
			for (const type of ["success", "error", "info", "warning"]) t[type](`${type} message`)
		})
		await expect(page.locator(".toast.toast-show")).toHaveCount(4)
		await expect(page.locator(".toast-icon")).toHaveCount(4)
	})

	test("still renders HTML in messages", async ({ page }) => {
		await page.evaluate(() => new ToastNotifier({ timeout: 0 }).show("<b>bold</b>"))
		await expect(page.locator(".toast b")).toHaveText("bold")
	})

	test("the label read out has no HTML tags in it", async ({ page }) => {
		await page.evaluate(() => new ToastNotifier({ timeout: 0 }).success("<b>Saved</b> it"))
		await expect(page.locator(".toast")).toHaveAttribute("aria-label", "Success notification: Saved it")
	})

	test("applies a custom theme object and icon", async ({ page }) => {
		await page.evaluate(() =>
			new ToastNotifier({ timeout: 0 }).show("x", { icon: "!", theme: { backgroundColor: "#1a1a1a", textColor: "#ffffff" } })
		)
		await expect(page.locator(".toast")).toHaveCSS("background-color", "rgb(26, 26, 26)")
		await expect(page.locator(".toast-custom-icon")).toHaveText("!")
	})

	test("dispatches toastOpened with the toast, message and options", async ({ page }) => {
		const detail = await page.evaluate(async () => {
			let seen = null
			document.addEventListener("toastOpened", (e) => {
				seen = { isToast: e.detail.toast.classList.contains("toast"), message: e.detail.message, timeout: e.detail.options.timeout }
			})
			await new ToastNotifier({ timeout: 0 }).show("hello")
			return seen
		})
		expect(detail).toEqual({ isToast: true, message: "hello", timeout: 0 })
	})

	test("role and aria-live can be overridden", async ({ page }) => {
		await page.evaluate(() => new ToastNotifier({ timeout: 0 }).error("x", { role: "alert", "aria-live": "off" }))
		await expect(page.locator(".toast")).toHaveAttribute("role", "alert")
		await expect(page.locator(".toast")).toHaveAttribute("aria-live", "off")
	})

	test("customContainerClass reaches every container", async ({ page }) => {
		await page.evaluate(() => {
			const t = new ToastNotifier({ timeout: 0, position: "top-left", customContainerClass: "mine" })
			t.show("x", { position: "bottom-left" })
		})
		await expect(page.locator('[data-position="bottom-left"]')).toHaveClass(/\bmine\b/)
	})
})

test.describe("queue", () => {
	test("never shows more than maxConcurrentToasts", async ({ page }) => {
		const counts = await page.evaluate(async () => {
			const t = new ToastNotifier({ timeout: 0, maxConcurrentToasts: 2 })
			for (let i = 0; i < 5; i++) t.show(`toast ${i}`)
			await wait(700)
			return toasts().length
		})
		expect(counts).toBe(2)
	})

	test("shows waiting toasts in order as others close", async ({ page }) => {
		const shown = await page.evaluate(async () => {
			const t = new ToastNotifier({ timeout: 0, maxConcurrentToasts: 1 })
			const seen = []
			for (const name of ["a", "b", "c"]) t.show(name, { showCloseButton: false })
			for (let i = 0; i < 3; i++) {
				await wait(100)
				seen.push(toasts().map((el) => el.textContent).join())
				t.hide(toasts()[0])
				await wait(600)
			}
			return seen
		})
		expect(shown).toEqual(["a", "b", "c"])
	})

	test("show() on a queued toast resolves with it once it appears", async ({ page }) => {
		const result = await page.evaluate(async () => {
			const t = new ToastNotifier({ timeout: 0, maxConcurrentToasts: 1 })
			const first = await t.show("first")
			const second = t.show("second")
			const isPromise = second instanceof Promise
			t.hide(first)
			return { isPromise, text: (await second)?.querySelector(".toast-content").textContent }
		})
		expect(result).toEqual({ isPromise: true, text: "second" })
	})

	test("removing a toast from the page by hand frees its place", async ({ page }) => {
		await page.evaluate(async () => {
			const t = new ToastNotifier({ timeout: 0, maxConcurrentToasts: 1 })
			const first = await t.show("first")
			t.show("second")
			first.remove()
		})
		await expect(page.locator(".toast-content")).toHaveText("second")
	})
})

test.describe("closing", () => {
	test("hide() accepts what show() returns", async ({ page }) => {
		await page.evaluate(() => {
			const t = new ToastNotifier({ timeout: 0 })
			t.hide(t.show("x"))
		})
		await expect(page.locator(".toast")).toHaveCount(0)
	})

	test("a toast hidden straight after it opens goes away", async ({ page }) => {
		await page.evaluate(async () => {
			const t = new ToastNotifier({ timeout: 0 })
			t.hide(await t.show("x"))
		})
		await expect(page.locator(".toast")).toHaveCount(0)
	})

	test("fires toastClosed once, even when closed twice before its timer ends", async ({ page }) => {
		const closed = await page.evaluate(async () => {
			let count = 0
			document.addEventListener("toastClosed", () => count++)
			const t = new ToastNotifier({ timeout: 300 })
			const el = await t.show("x")
			el.querySelector(".toast-close").click()
			t.hide(el)
			await wait(800)
			return count
		})
		expect(closed).toBe(1)
	})

	test("closes by itself after the timeout", async ({ page }) => {
		await page.evaluate(() => new ToastNotifier({ timeout: 200 }).show("x"))
		await expect(page.locator(".toast")).toHaveCount(1)
		await expect(page.locator(".toast")).toHaveCount(0)
	})

	test("hovering pauses the timer and leaving resumes it", async ({ page }) => {
		await page.evaluate(() => new ToastNotifier({ timeout: 600 }).show("x"))
		await page.locator(".toast").hover()
		await page.waitForTimeout(1200)
		await expect(page.locator(".toast")).toHaveCount(1)
		await page.mouse.move(5, 700)
		await expect(page.locator(".toast")).toHaveCount(0)
	})

	test("moving the mouse does not restart the progress bar", async ({ page }) => {
		await page.evaluate(() => new ToastNotifier({ timeout: 4000 }).show("x"))
		await page.waitForTimeout(1500)
		await page.mouse.move(20, 600)
		await page.waitForTimeout(150)
		const scale = await page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector(".toast-progress-bar")).transform).a)
		expect(scale).toBeGreaterThan(0.3)
	})

	test("Escape closes toasts in every position, anchored ones too", async ({ page }) => {
		await page.evaluate(async () => {
			const t = new ToastNotifier({ timeout: 0 })
			await t.show("a", { position: "top-left" })
			await t.show("b", { position: "bottom-right" })
			await t.show("c", { anchor: document.getElementById("anchor") })
		})
		await expect(page.locator(".toast.toast-show")).toHaveCount(3)
		await page.keyboard.press("Escape")
		await expect(page.locator(".toast")).toHaveCount(0)
	})

	test("Enter on a link inside a toast does not close it", async ({ page }) => {
		await page.evaluate(() => new ToastNotifier({ timeout: 0 }).show('<a href="#next">Next</a>'))
		await page.locator(".toast a").focus()
		await page.keyboard.press("Enter")
		await page.waitForTimeout(500)
		await expect(page.locator(".toast")).toHaveCount(1)
	})

	test("closes when reduced motion is on", async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" })
		await page.evaluate(() => new ToastNotifier({ timeout: 200 }).show("x"))
		await expect(page.locator(".toast")).toHaveCount(1)
		await expect(page.locator(".toast")).toHaveCount(0)
	})
})

test.describe("destroy", () => {
	test("removes its toasts, containers, queue and timers", async ({ page }) => {
		const result = await page.evaluate(async () => {
			let closed = 0
			document.addEventListener("toastClosed", () => closed++)
			const t = new ToastNotifier({ timeout: 300, maxConcurrentToasts: 2 })
			t.show("a", { position: "top-left" })
			t.show("b", { position: "bottom-right" })
			t.show("anchored", { anchor: document.getElementById("anchor") })
			const queued = t.show("waiting")
			t.destroy()
			const resolved = await queued
			await wait(700)
			return { toasts: toasts().length, containers: document.querySelectorAll(".droplet-toast-container").length, closed, resolved }
		})
		expect(result).toEqual({ toasts: 0, containers: 0, closed: 0, resolved: null })
	})

	test("leaves another instance's toasts alone", async ({ page }) => {
		await page.evaluate(async () => {
			const a = new ToastNotifier({ timeout: 0 })
			const b = new ToastNotifier({ timeout: 0 })
			await a.show("from a")
			await b.show("from b")
			a.destroy()
		})
		await expect(page.locator(".toast-content")).toHaveText(["from b"])
	})
})

test.describe("anchoring", () => {
	const place = (page, options) =>
		page.evaluate(async (options) => {
			const anchor = document.getElementById("anchor")
			const el = await new ToastNotifier({ timeout: 0 }).show("Anchored", { anchor, ...options })
			await wait(500)
			const t = el.getBoundingClientRect()
			const a = anchor.getBoundingClientRect()
			const d = el.querySelector(".toast-droplet").getBoundingClientRect()
			const side = t.bottom <= a.top ? "top" : t.top >= a.bottom ? "bottom" : t.right <= a.left ? "left" : t.left >= a.right ? "right" : "overlap"
			return {
				side,
				point: el.querySelector(".toast-droplet").dataset.point,
				offX: Math.abs((d.left + d.right) / 2 - (a.left + a.right) / 2),
				offY: Math.abs((d.top + d.bottom) / 2 - (a.top + a.bottom) / 2),
				inView: t.left >= 0 && t.top >= 0 && t.right <= innerWidth && t.bottom <= innerHeight,
			}
		}, options)

	const pointer = { top: "bottom", bottom: "top", left: "right", right: "left" }
	for (const position of ["top", "bottom", "left", "right"]) {
		test(`position "${position}" sits on that side and points at the anchor`, async ({ page }) => {
			const result = await place(page, { position })
			expect(result.side).toBe(position)
			expect(result.point).toBe(pointer[position])
			expect(position === "top" || position === "bottom" ? result.offX : result.offY).toBeLessThan(3)
		})
	}

	test("preferredAnchorPosition works without a position", async ({ page }) => {
		expect((await place(page, { preferredAnchorPosition: "bottom" })).side).toBe("bottom")
	})

	for (const [position, style, expected] of [
		["top", "top:4px", "bottom"],
		["bottom", "top:756px", "top"],
		["left", "left:10px", "right"],
		["right", "left:1170px", "left"],
	]) {
		test(`flips from ${position} when there is no room`, async ({ page }) => {
			await page.evaluate((style) => (document.getElementById("anchor").style.cssText += style), style)
			const result = await place(page, { position })
			expect(result.side).toBe(expected)
			expect(result.inView).toBe(true)
		})
	}

	test("scrolling does not pile up touch listeners", async ({ page }) => {
		const counts = await page.evaluate(async () => {
			window.ontouchstart = null
			let count = 0
			const original = EventTarget.prototype.addEventListener
			EventTarget.prototype.addEventListener = function (type, ...rest) {
				if (type.startsWith("touch") && this.classList?.contains("toast")) count++
				return original.call(this, type, ...rest)
			}
			await new ToastNotifier({ timeout: 0 }).show("x", { anchor: document.getElementById("anchor") })
			const before = count
			for (let i = 0; i < 20; i++) window.dispatchEvent(new Event("scroll"))
			return { before, after: count }
		})
		expect(counts.after).toBe(counts.before)
	})
})

test.describe("accessibility", () => {
	test("an error toast does not take keyboard focus", async ({ page }) => {
		await page.locator("#field").focus()
		await page.evaluate(() => new ToastNotifier({ timeout: 0 }).error("Failed"))
		await page.waitForTimeout(200)
		await expect(page.locator("#field")).toBeFocused()
	})

	test("ids are unique when several toasts are open", async ({ page }) => {
		const ids = await page.evaluate(async () => {
			const t = new ToastNotifier({ timeout: 0 })
			await t.show("a")
			await t.show("b")
			return toasts().map((el) => [el.getAttribute("aria-describedby"), !!document.getElementById(el.getAttribute("aria-describedby"))])
		})
		expect(ids[0][0]).not.toBe(ids[1][0])
		expect(ids.every(([, exists]) => exists)).toBe(true)
	})

	test("every built-in type has at least 4.5:1 text contrast", async ({ page }) => {
		const low = await page.evaluate(async () => {
			const types = ["success", "error", "info", "warning", "neutral", "successLight", "errorLight", "infoLight", "warningLight", "highContrast", "positive", "negative", "accentBlue", "accentPink", "accentPurple", "accentTeal"]
			const lum = (color) => {
				const [r, g, b] = color.match(/\d+/g).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
				return 0.2126 * r + 0.7152 * g + 0.0722 * b
			}
			const t = new ToastNotifier({ timeout: 0, maxConcurrentToasts: 50 })
			const failures = []
			for (const type of types) {
				const { color, backgroundColor } = getComputedStyle(await t.show("x", { type }))
				const [hi, lo] = [lum(color), lum(backgroundColor)].sort((a, b) => b - a)
				if ((hi + 0.05) / (lo + 0.05) < 4.5) failures.push(type)
			}
			return failures
		})
		expect(low).toEqual([])
	})
})
