import { test, expect } from "@playwright/test"
import { readFileSync } from "node:fs"

const dist = (file) => readFileSync(new URL(`../dist/${file}`, import.meta.url), "utf8")
const script = dist("index.umd.js")
const css = dist("index.css")

// Tests run against the built files, the same ones people install
async function load(page, styles = css) {
	await page.goto("about:blank")
	await page.setContent(
		`<!doctype html><html lang="en"><head><style>:root { color-scheme: light dark }</style></head><body>
			<input id="field">
			<button id="anchor" style="position:fixed;left:590px;top:380px;width:100px;height:40px">Anchor</button>
		</body></html>`
	)
	await page.addStyleTag({ content: styles })
	await page.addScriptTag({ content: script })
	await page.evaluate(() => {
		window.wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
		window.anchor = document.getElementById("anchor")
		window.titles = () => [...document.querySelectorAll('.jtn-toast:not([data-state="closing"]) .jtn-title')].map((el) => el.textContent)
		window.make = (options) => (window.t = new ToastNotifier({ timeout: 0, ...options }))
	})
}

const toasts = (page) => page.locator(".jtn-toast")
let errors
test.beforeEach(async ({ page }) => {
	errors = []
	page.on("pageerror", (error) => errors.push(error.message))
	await load(page)
})
test.afterEach(() => expect(errors).toEqual([]))

test.describe("showing", () => {
	test("each type has its message and an icon", async ({ page }) => {
		await page.evaluate(() => {
			make({ max: 0 })
			for (const type of ["success", "error", "warning", "info", "loading"]) t[type](`${type} message`)
			t.show("neutral message")
		})
		for (const type of ["success", "error", "warning", "info", "loading", "neutral"]) {
			const toast = page.locator(`.jtn-toast[data-type="${type}"]`)
			await expect(toast.locator(".jtn-title")).toHaveText(`${type} message`)
			await expect(toast.locator("svg.jtn-icon path")).toHaveCount(1)
		}
	})

	test("text is never treated as HTML", async ({ page }) => {
		const html = "<img src=x onerror='window.hacked = true'>"
		await page.evaluate((html) => make().show(html, { description: html, icon: html, closeLabel: html, action: { label: html } }), html)
		await expect(page.locator(".jtn-title")).toHaveText(html)
		await expect(page.locator(".jtn-desc")).toHaveText(html)
		await expect(page.locator(".jtn-toast img, .jtn-live img")).toHaveCount(0)
		expect(await page.evaluate(() => window.hacked)).toBeUndefined()
	})

	test("takes elements for the message and the icon", async ({ page }) => {
		await page.evaluate(() => {
			const link = Object.assign(document.createElement("a"), { href: "#order", textContent: "Order 12" })
			make().show(link, { icon: "⚓" })
		})
		await expect(page.locator(".jtn-title a")).toHaveText("Order 12")
		await expect(page.locator(".jtn-icon")).toHaveText("⚓")
	})

	test("an action runs once, and closes the toast", async ({ page }) => {
		await page.evaluate(() => {
			window.runs = 0
			make().show("Archived", { action: { label: "Undo", onClick: () => window.runs++ } })
		})
		await page.getByRole("button", { name: "Undo" }).click()
		await expect(toasts(page)).toHaveCount(0)
		expect(await page.evaluate(() => window.runs)).toBe(1)
	})

	test("options for one toast win over the notifier's, and undefined means the default", async ({ page }) => {
		await page.evaluate(() => {
			make({ position: "top-left", droplet: "ring", closeButton: false })
			t.show("a")
			t.show("b", { position: "bottom-left", droplet: "solid", closeButton: undefined })
		})
		await expect(page.locator('[data-position="top-left"] .jtn-toast')).toHaveAttribute("data-drop", "ring")
		await expect(page.locator('[data-position="bottom-left"] .jtn-toast')).toHaveAttribute("data-drop", "solid")
		await expect(page.locator(".jtn-close:visible")).toHaveCount(0)
	})

	test("an unknown type, droplet or position still shows a toast", async ({ page }) => {
		await page.evaluate(() => make().show("x", { type: "successLight", droplet: "star", position: "middle" }))
		await expect(page.locator('[data-position="bottom-right"] .jtn-toast[data-type="neutral"][data-drop="drop"]')).toBeVisible()
	})

	test("the newest toast is nearest the edge", async ({ page }) => {
		const order = await page.evaluate(() => {
			for (const position of ["top-left", "bottom-left"]) for (const n of [1, 2]) (window.t ?? make()).show(`${position} ${n}`, { position })
			return Object.fromEntries(["top-left", "bottom-left"].map((p) => [p, [...document.querySelectorAll(`[data-position="${p}"] .jtn-title`)].map((el) => el.textContent)]))
		})
		expect(order["top-left"]).toEqual(["top-left 2", "top-left 1"])
		expect(order["bottom-left"]).toEqual(["bottom-left 1", "bottom-left 2"])
	})

	test("--jtn-inset and --jtn-z-index move the stacks", async ({ page }) => {
		await page.addStyleTag({ content: ":root { --jtn-inset: 60px; --jtn-z-index: 7 }" })
		await page.evaluate(() => make().show("x", { position: "top-right" }))
		const stack = page.locator(".jtn-stack")
		await expect(stack).toHaveCSS("top", "60px")
		await expect(stack).toHaveCSS("right", "60px")
		await expect(stack).toHaveCSS("z-index", "7")
	})
})

test.describe("changing a toast", () => {
	test("update() changes it in place and starts its timer", async ({ page }) => {
		const same = await page.evaluate(async () => {
			const toast = make().loading("Uploading", { description: "3 files" })
			const { element } = toast
			toast.update({ type: "success", title: "Uploaded", description: undefined, timeout: 400 })
			return element === document.querySelector(".jtn-toast") && document.querySelectorAll(".jtn-toast").length === 1
		})
		expect(same).toBe(true)
		await expect(page.locator(".jtn-title")).toHaveText("Uploaded")
		await expect(page.locator(".jtn-desc")).toBeHidden()
		await expect(toasts(page)).toHaveCount(0)
	})

	test("an update gives the timer its full time again", async ({ page }) => {
		const lasted = await page.evaluate(async () => {
			const toast = make({ timeout: 700 }).show("a")
			await wait(450)
			const start = performance.now()
			toast.update({ title: "b" })
			await new Promise((resolve) => toast.element.addEventListener("toastClosed", resolve))
			return performance.now() - start
		})
		expect(lasted).toBeGreaterThan(600)
	})

	test("showing the same id again changes the open toast, and can move it", async ({ page }) => {
		const same = await page.evaluate(() => {
			const first = make().show("Copied", { id: "copy", description: "Link" })
			const second = t.success("Copied again", { id: "copy", anchor })
			return first === second
		})
		expect(same).toBe(true)
		await expect(toasts(page)).toHaveCount(1)
		await expect(toasts(page)).toHaveAttribute("data-side", "top")
		await expect(toasts(page)).toHaveAttribute("data-type", "success")
		await expect(page.locator(".jtn-desc")).toBeHidden()
		await expect(page.locator(".jtn-stack")).toHaveCount(0)
	})

	test("an id can be used again after its toast has closed", async ({ page }) => {
		await page.evaluate(() => {
			make().show("one", { id: "x" }).close()
			t.show("two", { id: "x" })
		})
		await expect(page.locator(".jtn-title")).toHaveText(["two"])
	})

	test("keyboard focus stays on the action when an update moves it", async ({ page }) => {
		await page.evaluate(() => {
			const toast = make().show("a", { action: { label: "Undo" } })
			toast.element.querySelector(".jtn-action").focus()
			toast.update({ description: "More" })
		})
		await expect(page.getByRole("button", { name: "Undo" })).toBeFocused()
	})
})

test.describe("promise", () => {
	test("shows the result, using the value", async ({ page }) => {
		const value = await page.evaluate(() => make().promise(wait(100).then(() => 3), { loading: "Sending", success: (n) => `${n} sent` }))
		expect(value).toBe(3)
		await expect(page.locator('.jtn-toast[data-type="success"] .jtn-title')).toHaveText("3 sent")
	})

	test("shows the error, still rejects, and is quiet when nobody is waiting", async ({ page }) => {
		const caught = await page.evaluate(async () => {
			const fail = () => wait(50).then(() => { throw new Error("offline") })
			make().promise(fail, { loading: "a", error: (e) => `Failed: ${e.message}` }) // No catch: must not raise an error on the page
			return t.promise(fail(), { loading: "b", error: "Failed" }).catch((e) => e.message)
		})
		expect(caught).toBe("offline")
		await expect(page.locator('.jtn-toast[data-type="error"] .jtn-title')).toHaveText(["Failed: offline", "Failed"])
	})

	test("closes when there is no message for the result", async ({ page }) => {
		await page.evaluate(() => make().promise(wait(50), { loading: "a" }))
		await expect(toasts(page)).toHaveCount(0)
	})

	test("still tells you the result if you closed the loading toast", async ({ page }) => {
		await page.evaluate(async () => {
			const task = make().promise(wait(500), { loading: "a", success: "Done" })
			document.querySelector(".jtn-close").click()
			await task
		})
		await expect(page.locator(".jtn-title")).toHaveText(["Done"])
	})

	test("shows nothing after destroy()", async ({ page }) => {
		await page.evaluate(async () => {
			const task = make().promise(wait(100), { loading: "a", success: "Done" })
			t.destroy()
			await task
			await wait(50)
		})
		await expect(toasts(page)).toHaveCount(0)
	})
})

test.describe("queue", () => {
	test("max is respected, and waiting toasts appear in order", async ({ page }) => {
		const seen = await page.evaluate(async () => {
			make({ max: 1 })
			for (const name of ["a", "b", "c"]) t.show(name)
			const seen = []
			for (let i = 0; i < 3; i++) {
				seen.push(titles().join())
				document.querySelector(".jtn-close").click()
				await wait(300)
			}
			return seen
		})
		expect(seen).toEqual(["a", "b", "c"])
	})

	test("max: 0 has no limit, and anchored toasts don't count", async ({ page }) => {
		const counts = await page.evaluate(() => {
			make({ max: 0 })
			for (let i = 0; i < 8; i++) t.show(`${i}`)
			const unlimited = titles().length
			t.destroy()
			make({ max: 1 })
			t.show("anchored", { anchor })
			t.show("stacked")
			t.show("waiting")
			return [unlimited, titles().join()]
		})
		expect(counts).toEqual([8, "anchored,stacked"])
	})

	test("a waiting toast can be changed or closed before it appears", async ({ page }) => {
		await page.evaluate(() => {
			const first = make({ max: 1 }).show("first")
			const second = t.show("second")
			const third = t.show("third")
			second.close()
			third.update({ title: "third, changed" })
			first.close()
		})
		await expect(page.locator(".jtn-title")).toHaveText(["third, changed"])
	})

	test("removing a toast from the page by hand frees its place", async ({ page }) => {
		await page.evaluate(() => {
			const first = make({ max: 1 }).show("first")
			t.show("second")
			first.element.remove()
		})
		await expect(page.locator(".jtn-title")).toHaveText(["second"])
	})
})

test.describe("closing", () => {
	test("hide() takes a toast or an id, and ignores nothing", async ({ page }) => {
		await page.evaluate(() => {
			make()
			t.hide(t.show("a"))
			t.show("b", { id: "b" })
			t.hide("b")
			t.hide(null)
			t.show("c")
		})
		await expect(page.locator(".jtn-title")).toHaveText(["c"])
	})

	for (const droplet of ["drop", "teardrop", "solid", "ring", "bubbles"]) {
		test(`${droplet} closes when its timer ends`, async ({ page }) => {
			const lasted = await page.evaluate(async (droplet) => {
				const start = performance.now()
				const toast = make({ timeout: 500, droplet }).show("x")
				await new Promise((resolve) => toast.element.addEventListener("toastClosed", resolve))
				return performance.now() - start
			}, droplet)
			expect(lasted).toBeGreaterThan(450)
			expect(lasted).toBeLessThan(1500)
			await expect(toasts(page)).toHaveCount(0)
		})
	}

	// Many sites have this rule. It used to be able to close every toast at once
	for (const rule of ["animation-duration: .01ms !important; animation-iteration-count: 1 !important", "animation: none !important"]) {
		test(`the timer survives a site-wide "${rule.split(";")[0]}"`, async ({ page }) => {
			await page.emulateMedia({ reducedMotion: "reduce" })
			await page.addStyleTag({ content: `*, ::before, ::after { ${rule}; transition-duration: .01ms !important }` })
			const lasted = await page.evaluate(async () => {
				const start = performance.now()
				const toast = make({ timeout: 700 }).show("x")
				await new Promise((resolve) => toast.element.addEventListener("toastClosed", resolve))
				return performance.now() - start
			})
			expect(lasted).toBeGreaterThan(650)
			expect(lasted).toBeLessThan(2000)
		})
	}

	test("hovering pauses the timer, unless that is turned off", async ({ page }) => {
		for (const pauseOnHover of [true, false]) {
			await page.mouse.move(5, 300)
			await page.evaluate((pauseOnHover) => make({ timeout: 700, pauseOnHover }).show("x"), pauseOnHover)
			await toasts(page).hover()
			if (pauseOnHover) {
				await page.waitForTimeout(1300)
				await expect(toasts(page)).toHaveCount(1)
				await page.mouse.move(5, 300)
			}
			await expect(toasts(page)).toHaveCount(0)
		}
	})

	test("the timer waits while the page is in the background", async ({ page }) => {
		await page.evaluate(() => {
			window.away = true
			Object.defineProperty(document, "hidden", { get: () => window.away })
			make({ timeout: 300 }).show("x")
		})
		await page.waitForTimeout(800)
		await expect(toasts(page)).toHaveCount(1)
		await page.evaluate(() => {
			window.away = false
			document.dispatchEvent(new Event("visibilitychange"))
		})
		await expect(toasts(page)).toHaveCount(0)
	})

	test("Escape closes toasts everywhere", async ({ page }) => {
		await page.evaluate(() => {
			make().show("a", { position: "top-left" })
			t.show("b")
			t.show("c", { anchor })
		})
		await expect(toasts(page)).toHaveCount(3)
		await page.keyboard.press("Escape")
		await expect(toasts(page)).toHaveCount(0)
	})

	test("events reach the document once each, with the toast", async ({ page }) => {
		const seen = await page.evaluate(async () => {
			const seen = []
			let toast
			for (const name of ["toastOpened", "toastClosed"]) document.addEventListener(name, (e) => seen.push([name, e.detail.toast.id]))
			toast = make({ timeout: 200 }).show("x", { id: "mine" })
			toast.close()
			toast.close()
			await wait(500)
			return seen
		})
		expect(seen).toEqual([["toastOpened", "mine"], ["toastClosed", "mine"]])
	})

	test("destroy() clears everything it made, leaves others alone, and can be followed by show()", async ({ page }) => {
		const result = await page.evaluate(async () => {
			const other = new ToastNotifier({ timeout: 0 })
			other.show("other", { position: "top-left" })
			make({ max: 1, timeout: 200 })
			t.show("a")
			t.show("waiting")
			t.show("anchored", { anchor })
			t.destroy()
			const after = titles().join()
			await wait(400)
			t.show("again", { timeout: 0 })
			return { after, stacks: document.querySelectorAll(".jtn-stack").length, titles: titles().join() }
		})
		expect(result).toEqual({ after: "other", stacks: 2, titles: "other,again" })
	})

	test("listens to the page only while a toast is open", async ({ page }) => {
		const active = await page.evaluate(async () => {
			let active = 0
			for (const target of [window, document]) {
				const add = target.addEventListener
				target.addEventListener = function (type, run, options) {
					active++
					options?.signal?.addEventListener("abort", () => active--)
					return add.call(this, type, run, options)
				}
			}
			make()
			const counts = [active]
			t.show("a")
			t.show("b", { anchor })
			counts.push(active > 0)
			t.destroy()
			counts.push(active)
			return counts
		})
		expect(active).toEqual([0, true, 0])
	})
})

test.describe("swiping", () => {
	// Made-up pointers can't be captured, so skip that part
	const swipe = (page, distance) =>
		page.evaluate((distance) => {
			Element.prototype.setPointerCapture = () => {}
			const { element } = make().show("x")
			const fire = (type, clientX) => element.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 9, pointerType: "touch", isPrimary: true, clientX }))
			fire("pointerdown", 100)
			for (const part of [0.3, 0.6, 1]) fire("pointermove", 100 + distance * part)
			const moved = element.style.translate
			fire("pointerup", 100 + distance)
			return { moved, state: element.dataset.state, translate: element.style.translate }
		}, distance)

	test("a long swipe closes the toast", async ({ page }) => {
		expect(await swipe(page, -120)).toMatchObject({ moved: "-120px", state: "closing" })
		await expect(toasts(page)).toHaveCount(0)
	})
	test("a short one puts it back", async ({ page }) => {
		expect(await swipe(page, 40)).toEqual({ moved: "40px", state: "open", translate: "" })
	})
})

test.describe("anchoring", () => {
	const place = (page, options, style = "") =>
		page.evaluate(async ({ options, style }) => {
			anchor.style.cssText += style
			const { element } = make().show("Anchored", { anchor, ...options })
			await Promise.all(element.getAnimations().map((animation) => animation.finished))
			const t = element.getBoundingClientRect()
			const a = anchor.getBoundingClientRect()
			const d = element.querySelector(".jtn-drop").getBoundingClientRect()
			const side = t.bottom <= a.top ? "top" : t.top >= a.bottom ? "bottom" : t.right <= a.left ? "left" : t.left >= a.right ? "right" : "overlap"
			const miss = side === "top" || side === "bottom" ? (d.left + d.right - a.left - a.right) / 2 : (d.top + d.bottom - a.top - a.bottom) / 2
			return { side, onTarget: Math.abs(miss) < 3, inView: t.left >= 0 && t.top >= 0 && t.right <= innerWidth && t.bottom <= innerHeight }
		}, { options, style })

	for (const position of ["top", "bottom", "left", "right"]) {
		test(`sits on the ${position}, pointing at the anchor`, async ({ page }) => {
			expect(await place(page, { position })).toEqual({ side: position, onTarget: true, inView: true })
		})
	}

	for (const [position, style, side] of [
		["top", "top:4px", "bottom"],
		["bottom", "top:756px", "top"],
		["left", "left:10px", "right"],
		["right", "left:1170px", "left"],
	]) {
		test(`flips from the ${position} when there is no room`, async ({ page }) => {
			expect(await place(page, { position }, style)).toMatchObject({ side, inView: true })
		})
	}

	test("a corner as the notifier's default still anchors on top", async ({ page }) => {
		await page.evaluate(() => make({ position: "top-right" }).show("x", { anchor: () => anchor }))
		await expect(toasts(page)).toHaveAttribute("data-side", "top")
	})

	test("goes to the corner when the anchor isn't on the page", async ({ page }) => {
		await page.evaluate(() => {
			make().show("a", { anchor: null })
			t.show("b", { anchor: () => undefined, position: "left" })
			t.show("c", { anchor: document.createElement("b") })
		})
		await expect(page.locator('[data-position="bottom-right"] .jtn-toast')).toHaveCount(3)
	})

	test("follows an anchor inside a scrolling element, and stays put if it goes", async ({ page }) => {
		const result = await page.evaluate(async () => {
			const box = document.createElement("div")
			box.style.cssText = "position:fixed;left:200px;top:200px;width:300px;height:300px;overflow:auto"
			box.innerHTML = '<div style="height:900px;padding:200px 60px"><button>Row</button></div>'
			document.body.append(box)
			const { element } = make().show("x", { anchor: box.querySelector("button") })
			const top = () => parseFloat(element.style.top)
			const before = top()
			box.scrollTop = 50
			await wait(100)
			const scrolled = top()
			box.remove()
			dispatchEvent(new Event("resize"))
			await wait(100)
			return { moved: before - scrolled, stayed: top() === scrolled }
		})
		expect(result.moved).toBeCloseTo(50, 0)
		expect(result.stayed).toBe(true)
	})
})

test.describe("accessibility", () => {
	test("messages are read out from regions that were there first, errors urgently", async ({ page }) => {
		const result = await page.evaluate(() => {
			make()
			const before = document.querySelectorAll(".jtn-live").length
			t.show("Saved", { description: "All files" })
			t.show("Sent")
			t.error("Failed")
			const read = (live) => [...document.querySelectorAll(`.jtn-live[aria-live="${live}"] > *`)].map((el) => el.textContent)
			return { before, after: document.querySelectorAll(".jtn-live").length, polite: read("polite"), assertive: read("assertive") }
		})
		expect(result).toEqual({ before: 2, after: 2, polite: ["Saved. All files", "Sent"], assertive: ["Failed"] })
	})

	test("a toast never takes focus, and gives it back when it closes", async ({ page }) => {
		await page.locator("#field").focus()
		await page.evaluate(() => make({ timeout: 500 }).error("Failed"))
		await expect(page.locator("#field")).toBeFocused()
		await page.getByRole("button", { name: "Dismiss" }).focus()
		await page.waitForTimeout(1000)
		await expect(toasts(page)).toHaveCount(1) // Focus stops the timer
		await page.keyboard.press("Enter")
		await expect(page.locator("#field")).toBeFocused()
		await expect(toasts(page)).toHaveCount(0)
	})

	for (const colorScheme of ["light", "dark"]) {
		for (const glossy of [true, false]) {
			test(`contrast in ${colorScheme}, ${glossy ? "glossy" : "flat"}`, async ({ page }) => {
				await page.emulateMedia({ colorScheme })
				const { low, lowest } = await page.evaluate((glossy) => {
					const context = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })
					const light = (color) => {
						context.fillStyle = color
						context.fillRect(0, 0, 1, 1)
						const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
						return 0.2126 * r + 0.7152 * g + 0.0722 * b
					}
					const ratio = (a, b) => {
						const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x)
						return (hi + 0.05) / (lo + 0.05)
					}
					const low = []
					const lowest = {}
					make({ max: 0, glossy })
					for (const droplet of ["drop", "teardrop", "solid", "ring", "bubbles"]) {
						for (const type of ["success", "error", "warning", "info", "neutral"]) {
							const { element } = t.show("x", { type, droplet, description: "y", action: { label: "z" } })
							const get = (selector, name) => getComputedStyle(element.querySelector(selector))[name]
							const surface = get(".jtn-skin", "backgroundColor")
							const liquid = droplet === "ring" ? [surface] : [get(".jtn-liquid", "backgroundColor"), get(".jtn-level", "backgroundColor")]
							const behindText = glossy ? [surface] : liquid // Glossy liquid fades out before the text
							for (const [part, color, behind, least] of [
								["title", get(".jtn-title", "color"), behindText, 4.5],
								["description", get(".jtn-desc", "color"), behindText, 4.5],
								["action", get(".jtn-action", "color"), behindText, 4.5],
								["close", get(".jtn-close", "color"), behindText, 3],
								["icon", get(".jtn-icon", "stroke"), liquid, 3],
							]) {
								const value = Math.min(...behind.map((back) => ratio(color, back)))
								lowest[part] = Math.min(lowest[part] ?? 99, +value.toFixed(2))
								if (value < least) low.push(`${droplet} ${type} ${part} ${value.toFixed(2)}`)
							}
						}
					}
					return { low, lowest }
				}, glossy)
				test.info().annotations.push({ type: "lowest", description: JSON.stringify(lowest) })
				if (process.env.SHOW_CONTRAST) console.log(colorScheme, glossy ? "glossy" : "flat", lowest)
				expect(low).toEqual([])
			})
		}
	}

	test("Windows high contrast keeps the icon, edge and text visible", async ({ page, browserName }) => {
		test.skip(browserName !== "chromium", "Only Chromium can emulate it")
		await page.emulateMedia({ forcedColors: "active" })
		await page.evaluate(() => make().success("x"))
		const look = await page.evaluate(() => {
			const probe = document.body.appendChild(document.createElement("i"))
			probe.style.color = "CanvasText"
			const get = (selector, name) => getComputedStyle(document.querySelector(selector))[name]
			return { text: getComputedStyle(probe).color, icon: get(".jtn-icon", "stroke"), edge: get(".jtn-edge", "stroke"), liquid: get(".jtn-liquid", "opacity") }
		})
		expect(look.icon).toBe(look.text)
		expect(look.edge).toBe(look.text)
		expect(look.liquid).toBe("0")
	})
})

test.describe("other pages", () => {
	test("on a right-to-left page the icon and its liquid move to the right", async ({ page }) => {
		const result = await page.evaluate(() => {
			document.documentElement.dir = "rtl"
			const { element } = make().show("نص")
			const middle = (selector) => { const r = element.querySelector(selector).getBoundingClientRect(); return (r.left + r.right) / 2 }
			return { flipped: middle(".jtn-drop") > middle(".jtn-title") && middle(".jtn-close") < middle(".jtn-title"), away: element.style.getPropertyValue("--_away") }
		})
		expect(result).toEqual({ flipped: true, away: "left" })
	})

	test("browsers without light-dark() get readable light toasts", async ({ page }) => {
		await load(page, css.replaceAll("light-dark(", "not-a-function("))
		await page.emulateMedia({ colorScheme: "dark" })
		await page.evaluate(() => make().success("x", { droplet: "solid" }))
		await expect(page.locator(".jtn-skin")).toHaveCSS("background-color", "rgb(255, 255, 255)")
		await expect(toasts(page)).toHaveCSS("color", "rgb(27, 31, 36)")
		expect(await page.locator(".jtn-level").evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)")
	})

	test("a class can set the theme for one toast", async ({ page }) => {
		await page.addStyleTag({ content: ".billing { --jtn-surface: #0f2747; --jtn-text: #eaf2ff }" })
		await page.evaluate(() => make().info("x", { className: "billing" }))
		await expect(page.locator(".jtn-skin")).toHaveCSS("background-color", "rgb(15, 39, 71)")
		await expect(toasts(page)).toHaveCSS("color", "rgb(234, 242, 255)")
	})
})
