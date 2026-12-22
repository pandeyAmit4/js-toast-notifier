// Builds dist/ from src/, and puts the result in the demo page
import { build } from "esbuild"
import { execFileSync } from "node:child_process"
import { readFileSync, rmSync, writeFileSync } from "node:fs"

const { version } = JSON.parse(readFileSync("package.json", "utf8"))
const banner = `/*! js-toast-notifier ${version} | MIT */`
// The oldest browsers with color-mix(), which the styles need
const target = ["chrome111", "edge111", "firefox113", "safari16.4"]
const shared = { bundle: true, minify: true, target, logLevel: "warning" }

rmSync("dist", { recursive: true, force: true })

// Types first: this also type-checks, so a mistake stops the build
execFileSync("node_modules/.bin/tsc", [], { stdio: "inherit" })
const types = readFileSync("node_modules/.cache/types/index.d.ts", "utf8")

const script = { ...shared, entryPoints: ["src/index.ts"] }
await Promise.all([
	build({ ...script, format: "esm", outfile: "dist/index.esm.js", banner: { js: banner } }),
	build({ ...script, format: "cjs", outfile: "dist/index.cjs", banner: { js: banner } }),
	// For a script tag, this sets window.ToastNotifier
	build({
		...script,
		format: "cjs",
		outfile: "dist/index.umd.js",
		banner: {
			js: `${banner}\n(function(g,f){if(typeof module=="object"&&module.exports)f(module);else{var m={exports:{}};f(m);g.ToastNotifier=m.exports.ToastNotifier}})(typeof globalThis<"u"?globalThis:self,function(module){`,
		},
		footer: { js: "});" },
	}),
	build({ ...shared, entryPoints: ["src/styles.css"], outfile: "dist/index.css", banner: { css: banner } }),
])
for (const file of ["index.d.ts", "index.d.cts"]) writeFileSync(`dist/${file}`, types)

// The demo page has 2.0 inside it, so it works on its own wherever it is opened
const page = readFileSync("docs/index.html", "utf8")
const fill = (html, tag, id, code) =>
	html.replace(new RegExp(`(<${tag} id="${id}">)[^]*?(</${tag}>)`), (_, start, end) => `${start}\n${code.trim()}\n${end}`)
writeFileSync(
	"docs/index.html",
	fill(fill(page, "style", "toast-2-css", readFileSync("dist/index.css", "utf8")), "script", "toast-2-js", readFileSync("dist/index.umd.js", "utf8"))
)
