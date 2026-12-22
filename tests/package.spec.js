import { test, expect } from "@playwright/test"
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { gzipSync } from "node:zlib"
import { fileURLToPath } from "node:url"

const root = new URL("../", import.meta.url)
const read = (file) => readFileSync(new URL(file, root), "utf8")
const pkg = JSON.parse(read("package.json"))
const paths = (value) => (typeof value === "string" ? [value] : Object.values(value).flatMap(paths))

test("every file package.json points to exists", () => {
	const files = [pkg.main, pkg.module, pkg.types, pkg.unpkg, pkg.jsdelivr, ...paths(pkg.exports)]
	expect(files.filter((file) => !existsSync(new URL(file, root)))).toEqual([])
})

test("loads with require and import, and is safe on a server", async () => {
	const cjs = createRequire(import.meta.url)("js-toast-notifier")
	const esm = await import("js-toast-notifier")
	for (const ToastNotifier of [cjs.default, cjs.ToastNotifier, esm.default, esm.ToastNotifier]) {
		const toast = new ToastNotifier()
		const shown = toast.success("x", { id: "a" })
		expect(shown.id).toBe("a")
		shown.update({ title: "y" })
		shown.close()
		toast.hide(shown)
		toast.hide(null)
		expect(await toast.promise(Promise.resolve(1), { loading: "x", success: "y" })).toBe(1)
		toast.destroy()
	}
})

test("the types work with import and require", () => {
	test.slow()
	const run = (args) => execFileSync(process.execPath, [fileURLToPath(new URL("node_modules/typescript/bin/tsc", root)), ...args], { cwd: fileURLToPath(root), encoding: "utf8" })
	expect(run(["-p", "tests/types"])).toBe("")
})

test("stays small", () => {
	const size = (file) => gzipSync(read(file)).length
	expect(size("dist/index.esm.js")).toBeLessThan(6 * 1024)
	expect(size("dist/index.css")).toBeLessThan(3.5 * 1024)
})

test("the demo page has this build inside it", () => {
	const page = read("docs/index.html")
	expect(page).toContain(read("dist/index.umd.js").trim())
	expect(page).toContain(read("dist/index.css").trim())
})
