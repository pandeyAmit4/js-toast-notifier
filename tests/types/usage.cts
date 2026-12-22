import toastNotifier = require("js-toast-notifier")

const toast = new toastNotifier.ToastNotifier()
toast.info("From CommonJS").close()
new toastNotifier.default()
