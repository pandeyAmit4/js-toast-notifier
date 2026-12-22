import { test, expect } from "@playwright/test"
import { existsSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"

const root = new URL("../", import.meta.url)
const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8"))
const paths = (value) => (typeof value === "string" ? [value] : Object.values(value).flatMap(paths))

test("every file package.json points to exists", () => {
	const files = [pkg.main, pkg.module, pkg.types, pkg.browser, pkg.unpkg, ...paths(pkg.exports)]
	expect(files.filter((file) => !existsSync(new URL(file, root)))).toEqual([])
})

test("the shipped SCSS matches the source", () => {
	const read = (file) => readFileSync(new URL(file, root), "utf8")
	expect(read("dist/toast.scss")).toBe(read("src/styles/toast.scss"))
})

test("loads with require and import, and is safe on a server", async () => {
	const cjs = createRequire(import.meta.url)("../dist/index.cjs")
	const esm = await import("../dist/index.esm.js")
	for (const ToastNotifier of [cjs.default, cjs.ToastNotifier, esm.default, esm.ToastNotifier]) {
		const toast = new ToastNotifier()
		expect(toast.success("x")).toBeNull()
		expect(() => toast.hide(null)).not.toThrow()
		expect(() => toast.destroy()).not.toThrow()
	}
})

test("options are optional in the types", () => {
	const types = readFileSync(new URL("dist/index.d.ts", root), "utf8")
	expect(types).toMatch(/constructor\(options\?:/)
	expect(types).toMatch(/show\(message: any, options\?:/)
})
