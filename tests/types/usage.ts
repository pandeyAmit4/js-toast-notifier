// Not run: "npx tsc" checks that these compile, and that the marked lines don't
import ToastNotifier, { ToastNotifier as Named, type Toast, type ToastOptions } from "js-toast-notifier"

const toast = new ToastNotifier({ position: "top-right", max: 3, glossy: false })
new Named()
const shown: Toast = toast.success("Saved", { action: { label: "Undo", onClick: () => {} } })
shown.update({ type: "error", title: "Failed", description: document.createElement("b") })
shown.close()
toast.hide(shown)
toast.hide("some-id")
const options: ToastOptions = { anchor: () => document.querySelector("#save"), position: "left", droplet: "ring" }
toast.show("Hi", options)
const size: Promise<number> = toast.promise(Promise.resolve(3), { loading: "…", success: (n) => n.toFixed(), error: (e) => String(e) })
size.then(() => toast.destroy())
document.addEventListener("toastClosed", (e) => e.detail.toast.id)

// @ts-expect-error
toast.show("x", { type: "successLight" })
// @ts-expect-error
toast.show("x", { maxConcurrentToasts: 3 })
// @ts-expect-error
toast.show("x", { max: 3 })
