import { defaultIcons } from "./constants"
import { typeThemes, defaultThemes } from "./themes"

let nextId = 0

export function createToast(message, options) {
	const toast = document.createElement("div")
	const theme = getTheme(options)
	const type = options.type || "default"

	toast.className = `toast ${options.customClass || ""}`
	toast.setAttribute("role", options.role || "status")
	toast.setAttribute("aria-live", options["aria-live"] || (options.type === "error" ? "assertive" : "polite"))
	toast.setAttribute("aria-atomic", "true")

	// Add more descriptive labels based on type
	const toastTypeLabel = {
		success: "Success notification",
		error: "Error notification",
		warning: "Warning notification",
		info: "Information notification",
		default: "Notification"
	}

	if (options.showCloseButton !== false) {
		const closeInstruction = document.createElement("span")
		closeInstruction.id = `toast-close-instruction-${++nextId}`
		toast.setAttribute("aria-describedby", closeInstruction.id)
		closeInstruction.className = "sr-only" // visually hidden but available to screen readers
		closeInstruction.textContent = "Press Enter to close this notification"
		toast.appendChild(closeInstruction)
	}

	Object.assign(toast.style, {
		backgroundColor: theme.backgroundColor,
		color: theme.textColor,
		boxShadow: theme.boxShadow || "0 4px 12px rgba(0, 0, 0, 0.15)",
		// Add subtle border for light themes
		border: theme.backgroundColor.includes('#FFF') || 
			   theme.backgroundColor.includes('#EFF') || 
			   theme.backgroundColor.includes('#ECF') || 
			   theme.backgroundColor.includes('#FEF') ? 
			   '1px solid rgba(0,0,0,0.05)' : 'none'
	})

	const content = createContent(message, options, theme)
	toast.appendChild(content)

	// The message is the last child. Its text, not its HTML, is what gets read out
	const typeLabel = toastTypeLabel[type] || toastTypeLabel.default
	toast.setAttribute("aria-label", `${typeLabel}: ${content.lastChild.textContent}`)

	if (options.showCloseButton !== false) {
		const closeButton = createCloseButton(theme)
		toast.appendChild(closeButton)
	}

	if (options.anchor) {
		toast.classList.add("toast-anchored")
		const droplet = createDroplet(theme)
		toast.appendChild(droplet)
	}

	if (options.showProgress !== false && options.timeout) {
		const { progressBar, updateProgress } = createProgressBar(options)
		toast.appendChild(progressBar)
		toast._updateProgress = updateProgress
	}

	// Add better RTL support
	if (document.dir === 'rtl') {
		toast.setAttribute('dir', 'rtl')
		toast.style.textAlign = 'right'
	}

	// Add high contrast support
	if (window.matchMedia('(forced-colors: active)').matches) {
		toast.style.forcedColorAdjust = 'none'
		toast.style.backgroundColor = 'Canvas'
		toast.style.color = 'CanvasText'
		toast.style.borderColor = 'CanvasText'
	}

	// Reachable by keyboard, but never takes focus by itself
	toast.setAttribute("tabindex", "0")

	return toast
}

function getTheme(options) {
	if (options.type && typeThemes[options.type]) {
		return {
			...typeThemes[options.type],
			...options.theme,
		}
	}

	const baseTheme = defaultThemes[options.theme] || defaultThemes.light
	return {
		...baseTheme,
		...options.theme,
	}
}

function createContent(message, options, theme) {
	const wrapper = document.createElement("div")
	wrapper.className = "toast-content"
	wrapper.setAttribute("role", "presentation")

	// Only add default icon if no custom icon is provided
	if (!options.icon && options.type && defaultIcons[options.type]) {
		const icon = createIcon(options, theme)
		wrapper.appendChild(icon)
	}

	const messageEl = document.createElement("span")
	messageEl.innerHTML = message
	wrapper.appendChild(messageEl)

	return wrapper
}

function createIcon(options, theme) {
	const icon = document.createElement("div")
	icon.className = "toast-icon"
	icon.setAttribute("role", "img")
	icon.setAttribute("aria-label", `${options.type} icon`)
	icon.innerHTML = options.icon || defaultIcons[options.type]
	icon.style.color = theme.iconColor || theme.textColor
	return icon
}

function createCloseButton(theme) {
	const button = document.createElement("button")
	button.className = "toast-close"
	button.setAttribute("aria-label", "Close this notification")
	button.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`
	button.style.color = theme.textColor
	return button
}

function createDroplet(theme) {
	const droplet = document.createElement("div")
	droplet.className = "toast-droplet"
	droplet.setAttribute("role", "presentation")
	droplet.setAttribute("aria-hidden", "true")
	droplet.style.backgroundColor = theme.backgroundColor
	// Set initial data-point attribute
	droplet.setAttribute("data-point", "top") // Default position
	return droplet
}

function createProgressBar(options) {
	const progress = document.createElement("div")
	progress.className = "toast-progress"

	// Set custom styles if provided
	if (options.progressHeight) {
		progress.style.setProperty("--progress-height", options.progressHeight)
	}

	if (options.progressColor) {
		progress.style.setProperty("--progress-color", options.progressColor)
	}

	if (options.progressBackground) {
		progress.style.setProperty("--progress-background", options.progressBackground)
	}

	const bar = document.createElement("div")
	bar.className = "toast-progress-bar"
	progress.appendChild(bar)

	let startTime = null // null while paused or not started
	let elapsed = 0

	const updateProgress = (isPaused = false) => {
		if (isPaused) {
			if (startTime === null) return
			elapsed = Math.min(options.timeout, Date.now() - startTime)
			startTime = null

			// Hold the bar exactly where it stopped
			bar.style.transition = "none"
			bar.style.transform = `scaleX(${elapsed / options.timeout})`
			return
		}

		// Already running: starting again would send the bar back to the beginning
		if (startTime !== null) return
		startTime = Date.now() - elapsed
		bar.style.transition = `transform ${options.timeout - elapsed}ms linear`
		void progress.offsetWidth // Paint the current position before moving on from it
		requestAnimationFrame(() => {
			if (startTime !== null) bar.style.transform = "scaleX(1)"
		})
	}

	return { progressBar: progress, updateProgress }
}
