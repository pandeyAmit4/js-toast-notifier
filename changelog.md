# Changelog

## 1.0.15

Bug fixes only. Nothing in the API was removed.

### Fixed

- `maxConcurrentToasts` is now respected. Extra toasts wait and appear in order as others close. Anchored toasts don't count towards the limit.
- `show()` always returns a promise in the browser. For a waiting toast it used to return `undefined`; now it resolves when the toast appears, or with `null` if `destroy()` runs first.
- `hide()` accepts the promise from `show()` as well as the toast element.
- A toast hidden right after it opens no longer stays on the page.
- `toastClosed` fires once per toast. It used to fire again when the timer ran out on a toast already closed by hand.
- Hovering over a toast as it closes no longer restarts its timer.
- `destroy()` removes all of the instance's toasts, timers and empty containers, and leaves other instances' toasts alone.
- Escape closes the instance's toasts in every position, including anchored ones.
- Anchored toasts appear on the side you ask for (`top`, `bottom`, `left` or `right`), with the droplet pointing at the anchor. They flip when there is no room.
- Scrolling with an anchored toast open no longer adds touch listeners each time.
- `customContainerClass` applies to every container, not only the first.
- Enter and Space on a link or button inside a toast no longer close the toast.
- `require` in older tools: `main` pointed to a file that didn't exist.
- `js-toast-notifier/toast.scss` was out of date with the source.
- TypeScript no longer requires options for the constructor and methods.
- Creating and destroying a notifier during server rendering no longer throws.

### Accessibility

- Error toasts no longer take keyboard focus.
- `warning` and `accentTeal` are darker, to reach 4.5:1 text contrast.
- Screen reader labels contain the message text without HTML tags, and element ids are unique.

### Added

- The `toastOpened` event and the `role`, `aria-live` and `safeMargin` options, which were documented but didn't work.

### Documentation

- Removed `reducedMotion` and `mobileBreakpoint`, which never did anything. Reduced motion is always respected.
- Added a warning about putting untrusted text in messages, which are rendered as HTML.
