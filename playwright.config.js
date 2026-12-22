import { defineConfig } from "@playwright/test"

const ci = !!process.env.CI

export default defineConfig({
	testDir: "tests",
	fullyParallel: true,
	forbidOnly: ci,
	timeout: 15000,
	reporter: ci ? [["github"], ["list"]] : "list",
	use: { viewport: { width: 1280, height: 800 } },
	projects: ci
		? ["chromium", "firefox", "webkit"].map((browserName) => ({ name: browserName, use: { browserName } }))
		: // Locally, use the installed Chrome so no browser download is needed
			[{ name: "chrome", use: { browserName: "chromium", channel: "chrome" } }],
})
