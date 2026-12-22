import { test, expect } from "@playwright/test"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))
let errors

// 2.0 is inside the page. 1.x comes from a CDN, so serve an installed copy of it instead
async function open(page, version) {
	errors = []
	page.on("pageerror", (error) => errors.push(error.message))
	await page.route(/^https:/, (route) => {
		const url = new URL(route.request().url())
		if (url.host === "demo.test") return route.fulfill({ path: file(`docs${url.pathname === "/" ? "/index.html" : url.pathname}`) })
		const match = url.pathname.match(/js-toast-notifier@1\/dist\/(.+)$/)
		return match ? route.fulfill({ path: file(`node_modules/js-toast-notifier-1/dist/${match[1]}`) }) : route.fulfill({ contentType: "text/css", body: "" })
	})
	await page.goto(`https://demo.test/?version=${version}`)
	await expect(page.locator(version === 1 ? ".toast.toast-show" : ".jtn-toast")).toHaveCount(1)
}

test.afterEach(() => expect(errors).toEqual([]))

const runExamples = async (page, toast) => {
	const runs = page.locator(".run:visible")
	const count = await runs.count()
	expect(count).toBe(6)
	for (let i = 0; i < count; i++) {
		await runs.nth(i).click()
		await expect(page.locator(toast).first()).toBeVisible()
		await page.keyboard.press("Escape")
	}
}

test.describe("demo page on 1.x", () => {
	test.beforeEach(({ page }) => open(page, 1))

	test("controls change the toast and the code together", async ({ page }) => {
		await page.getByLabel("Error", { exact: true }).check()
		await page.getByLabel("Bottom right", { exact: true }).check()
		await expect(page.locator("#code")).toHaveText("toast.error('Changes saved', {\n  position: 'bottom-right'\n});")
		await expect(page.locator('[data-position="bottom-right"] .toast')).toHaveCount(1)
	})

	test("a typed message is shown as text, not run as HTML", async ({ page }) => {
		await page.getByLabel("Message").fill("<img src=x>")
		await page.keyboard.press("Enter")
		await expect(page.locator(".toast.toast-show .toast-content")).toHaveText("<img src=x>")
		await expect(page.locator(".toast img")).toHaveCount(0)
	})

	test("every example runs", ({ page }) => runExamples(page, ".toast.toast-show"))
})

test.describe("demo page on the 2.0 beta", () => {
	test.beforeEach(({ page }) => open(page, 2))

	test("switching version swaps the design, code, controls and link", async ({ page }) => {
		await expect(page.locator("#code")).toContainText("toast.success(")
		await page.getByLabel("Neutral", { exact: true }).check()
		await page.getByLabel("1.x, stable").check()
		await expect(page.locator(".toast.toast-show")).toHaveCount(1)
		await expect(page.locator(".jtn-toast")).toHaveCount(0)
		await expect(page.locator("#code")).toContainText("toast.success(")
		await expect(page.getByLabel("Teardrop")).toBeHidden()
		await expect(page).toHaveURL(/version=1/)
	})

	for (const droplet of ["Drop", "Teardrop", "Solid", "Ring", "Bubbles"]) {
		test(`${droplet} works on every side, in a corner, and closes on time`, async ({ page }) => {
			await page.getByLabel(droplet, { exact: true }).check()
			for (const side of ["Top", "Right", "Bottom", "Left"]) {
				await page.getByLabel(side, { exact: true }).check()
				const toast = page.locator('.jtn-toast[data-state="open"]')
				await expect(toast).toHaveAttribute("data-drop", droplet.toLowerCase())
				await expect(toast).toHaveAttribute("data-side", side.toLowerCase())
				// Measure once it has finished growing
				await toast.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)))
				const off = await toast.evaluate((el) => {
					const a = document.getElementById("show").getBoundingClientRect()
					const t = el.getBoundingClientRect()
					const d = el.querySelector(".jtn-drop").getBoundingClientRect()
					const side = el.dataset.side
					const upright = ["top", "bottom"].includes(side)
					// The drawn shape, tip included
					const line = el.querySelector(".jtn-edge path")
					const box = line.getBBox()
					const svg = line.ownerSVGElement.getBoundingClientRect()
					const edge = { left: svg.left + box.x, top: svg.top + box.y, right: svg.left + box.x + box.width, bottom: svg.top + box.y + box.height }
					const gap = { top: a.top - edge.bottom, bottom: edge.top - a.bottom, left: a.left - edge.right, right: edge.left - a.right }[side]
					return {
						gap,
						overlap: t.left < a.right && t.right > a.left && t.top < a.bottom && t.bottom > a.top,
						miss: upright ? Math.abs((d.left + d.right) / 2 - (a.left + a.right) / 2) : Math.abs((d.top + d.bottom) / 2 - (a.top + a.bottom) / 2),
					}
				})
				expect(off.overlap).toBe(false)
				expect(off.miss).toBeLessThan(3)
				expect(off.gap).toBeGreaterThan(0)
				expect(off.gap).toBeLessThan(15)
			}
			await page.getByLabel("Closes after").fill("1")
			// A corner away from the pointer, because hovering pauses the timer
			await page.getByLabel("Bottom right", { exact: true }).check()
			await expect(page.locator('.jtn-stack[data-position="bottom-right"] .jtn-toast')).toHaveCount(1)
			await expect(page.locator(".jtn-toast")).toHaveCount(0)
		})
	}

	test("the glossy look can be turned off in every style", async ({ page }) => {
		// Flat liquid covers the whole toast, so nothing is cut off, and it has a soft edge, not waves
		const look = () => page.locator('.jtn-toast[data-state="open"]').evaluate((el) => ({
			waves: getComputedStyle(el.querySelector(".jtn-level"), "::before").animationName === "jtn-wave",
			partial: getComputedStyle(el.querySelector(".jtn-liquid")).maskImage !== "none",
		}))
		await expect(page.locator(".jtn-toast")).not.toHaveAttribute("data-flat")
		expect(await look()).toEqual({ waves: true, partial: true })
		await page.getByLabel("Glossy liquid").uncheck()
		await expect(page.locator("#code")).toContainText("glossy: false")
		for (const droplet of ["Teardrop", "Solid", "Bubbles", "Ring", "Drop"]) {
			await page.getByLabel(droplet, { exact: true }).check()
			for (const place of ["Bottom left", "Top", "Right", "Bottom", "Left"]) {
				await page.getByLabel(place, { exact: true }).check()
				const toast = page.locator('.jtn-toast[data-state="open"]')
				await expect(toast).toHaveAttribute("data-flat", "")
				await expect(toast).toHaveAttribute("data-drop", droplet.toLowerCase())
				await page.waitForTimeout(50)
				expect(await look()).toEqual({ waves: false, partial: false })
			}
		}
		await page.getByLabel("Closes after").fill("1")
		await expect(page.locator(".jtn-toast")).toHaveCount(0)
	})

	test("every example runs", ({ page }) => runExamples(page, ".jtn-toast"))

	test("a loading toast turns into its result", async ({ page }) => {
		await page.getByRole("button", { name: "Save", exact: true }).click()
		const toast = page.locator(".jtn-stack .jtn-toast")
		await expect(toast).toHaveAttribute("data-type", "loading")
		await expect(toast).toHaveAttribute("data-type", "success")
		await expect(toast).toHaveCount(1)
	})

	for (const width of [340, 410, 800, 1000, 1400]) {
		test(`toasts in different positions never overlap at ${width}px`, async ({ page }) => {
			// Tall enough for all 12 toasts in one column, even when a wide font wraps the text
			await page.setViewportSize({ width, height: 1400 })
			await page.evaluate(() => {
				for (const position of ["bottom-right", "bottom-center", "bottom-left", "top-left", "top-center", "top-right"]) {
					const notifier = new ToastNotifier({ position, timeout: 0 })
					notifier.info("Changes saved")
					notifier.error("Upload failed", { description: "The file is over the 25 MB limit." })
				}
			})
			const overlaps = () => page.evaluate(() => {
				const boxes = [...document.querySelectorAll('.jtn-stack .jtn-toast:not([data-state="closing"])')].map((el) => el.getBoundingClientRect())
				return { count: boxes.length, hits: boxes.filter((a, i) => boxes.some((b, j) => i !== j && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)).length }
			})
			// Stacks slide when a neighbor grows, so wait for them to settle
			await expect.poll(overlaps).toEqual({ count: 12, hits: 0 })
			await page.locator('.jtn-stack[data-position="bottom-right"] .jtn-close').last().click()
			await expect.poll(overlaps).toEqual({ count: 11, hits: 0 })
		})
	}

	test("a new toast never opens on top of one in another position", async ({ page }) => {
		await page.setViewportSize({ width: 410, height: 900 })
		const overlap = await page.evaluate(() => {
			// The stacks themselves, since each toast also rises 12px as it opens
			const [first, second] = ["bottom-center", "bottom-right"].map((position) => new ToastNotifier({ position, timeout: 0 }).info("Changes saved").element.parentElement)
			return second.getBoundingClientRect().bottom > first.getBoundingClientRect().top && first.getBoundingClientRect().bottom > second.getBoundingClientRect().top
		})
		expect(overlap).toBe(false)
	})

	test("the mode button switches between light and dark, and is remembered", async ({ page }) => {
		await page.emulateMedia({ colorScheme: "light" })
		const surface = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
		const light = await surface()
		await page.getByRole("button", { name: "Dark mode" }).click()
		const dark = await surface()
		expect(dark).not.toBe(light)
		await page.reload()
		expect(await surface()).toBe(dark)
		await page.getByRole("button", { name: "Light mode" }).click()
		expect(await surface()).toBe(light)
	})

	test("fits a phone without sideways scrolling", async ({ page }) => {
		await page.setViewportSize({ width: 360, height: 740 })
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
	})
})

// An embedded preview shows the page without its address or any files beside it
test("2.0 works when the page is all that loads, and 1.x says why it can't", async ({ page }) => {
	errors = []
	page.on("pageerror", (error) => errors.push(error.message))
	await page.route(/^(https|file):/, (route) => route.abort())
	await page.goto(`data:text/html;charset=utf-8,${encodeURIComponent(readFileSync(file("docs/index.html"), "utf8"))}`)
	const toast = page.locator('.jtn-toast[data-state="open"]')
	await expect(toast).toHaveCount(1)
	await page.getByLabel("Ring", { exact: true }).check()
	await expect(toast).toHaveAttribute("data-drop", "ring")
	await page.getByLabel("1.x, stable").check()
	await expect(page.getByText("1.x couldn’t load")).toBeVisible()
	await expect(toast).toHaveCount(0)
	await page.getByLabel("2.0 beta").check()
	await expect(toast).toHaveCount(1)
	await expect(page.getByText("1.x couldn’t load")).toBeHidden()
})

// Chrome used to let a line of liquid through along the clipped edge at this scale
test.describe("at 150% screen scaling", () => {
	test.use({ deviceScaleFactor: 1.5, colorScheme: "light" })
	test("liquid never shows along the edge outside its own area", async ({ page }) => {
		await open(page, 2)
		// An odd pixel edge lands on half a device pixel, which is where the line appeared
		await page.evaluate(() => {
			document.querySelector(".wrap").style.visibility = "hidden"
			document.querySelectorAll(".jtn-toast").forEach((el) => el.remove())
			const anchor = document.body.appendChild(document.createElement("button"))
			anchor.style.cssText = "position: fixed; left: 360px; top: 100px; width: 90px; height: 36px"
			const { element } = new ToastNotifier({ droplet: "solid" }).info("Shared copy updated", { anchor, position: "left" })
			// Text height differs between browsers, so nudge it onto an odd pixel
			element.style.animation = "none"
			const edge = element.getBoundingClientRect().bottom
			anchor.style.top = `${100 + (2 * Math.ceil(edge / 2) + 1 - edge)}px`
			dispatchEvent(new Event("resize"))
		})
		const toast = page.locator('.jtn-toast[data-side="left"]')
		await toast.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)))
		const box = await toast.boundingBox()
		expect((box.y + box.height) % 2).toBeCloseTo(1, 1)
		// The neutral part of the bottom edge, well away from the liquid
		const shot = await page.screenshot({ clip: { x: box.x + 30, y: box.y + box.height - 3, width: 40, height: 5 } })
		const tint = await page.evaluate(async (data) => {
			const image = new Image()
			image.src = `data:image/png;base64,${data}`
			await image.decode()
			const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height })
			const context = canvas.getContext("2d")
			context.drawImage(image, 0, 0)
			const { data: pixels } = context.getImageData(0, 0, image.width, image.height)
			let most = 0
			for (let i = 0; i < pixels.length; i += 4) most = Math.max(most, pixels[i + 2] - pixels[i])
			return most
		}, shot.toString("base64"))
		expect(tint).toBeLessThan(40)
	})
})
