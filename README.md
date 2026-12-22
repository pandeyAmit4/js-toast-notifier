# JS Toast Notifier

Toasts that point at what changed. Attach a notification to any element, or stack them in a corner of the screen. Plain JavaScript with TypeScript types, and no dependencies.

**[Try it on the demo page](https://pandeyamit4.github.io/js-toast-notifier/)**

> This is the documentation for **2.0, which is in beta**. For the stable release, see the [1.x documentation](https://github.com/pandeyAmit4/js-toast-notifier/tree/v1.0.15#readme). Moving from 1.x? Read the [migration guide](https://github.com/pandeyAmit4/js-toast-notifier/blob/main/MIGRATION.md).

- The toast is a droplet: its tip points at the element, and the liquid inside it drains as the timer runs
- One toast can go from loading to done, without being replaced
- Light and dark, themed with CSS variables
- Announced by screen readers, usable by keyboard, and still for people who prefer less motion
- About 8 KB compressed, styles included

## Install

```bash
npm install js-toast-notifier@beta
```

```js
import ToastNotifier from 'js-toast-notifier';
import 'js-toast-notifier/style.css';

const toast = new ToastNotifier();
toast.success('Changes saved');
```

Or without a bundler:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/js-toast-notifier@beta/dist/index.css">
<script src="https://cdn.jsdelivr.net/npm/js-toast-notifier@beta/dist/index.umd.js"></script>
<script>
  const toast = new ToastNotifier();
  toast.success('Changes saved');
</script>
```

## Use

### Point at an element

```js
toast.success('Link copied', { anchor: document.querySelector('#share') });
```

It sits above the element, or on the side you choose with `position`. If there is no room there, it moves to another side. It follows the element as the page scrolls.

### Follow a task to its result

```js
toast.promise(save(), {
  loading: 'Saving…',
  success: (file) => `Saved ${file.name}`,
  error: 'Couldn’t save'
});
```

`promise()` returns the promise you gave it, so you can still wait for it and handle its errors.

### Offer an action

```js
toast.show('Conversation archived', {
  action: { label: 'Undo', onClick: () => restore() }
});
```

### Change a toast that is open

```js
const upload = toast.loading('Uploading…');
upload.update({ title: 'Almost there…' });
upload.update({ type: 'success', title: 'Uploaded' });
upload.close();
```

Or give it an `id`. Showing the same id again changes the open toast instead of adding another:

```js
toast.info('1 new message', { id: 'messages' });
toast.info('2 new messages', { id: 'messages' });
```

## Options

Pass options to the constructor to set defaults, or to a single call to override them.

| Option | Default | What it does |
|---|---|---|
| `type` | `'neutral'` | `success`, `error`, `warning`, `info`, `loading` or `neutral` |
| `description` | | A second line under the message |
| `position` | `'bottom-right'` | A corner: `top` or `bottom`, then `-left`, `-center` or `-right`. With an anchor: `top`, `right`, `bottom` or `left` |
| `anchor` | | The element to attach to, or a function that returns it. If it isn't on the page, the toast goes to the corner |
| `timeout` | `5000` | Milliseconds before it closes. `0` keeps it open |
| `action` | | One button: `{ label, onClick }`. The toast closes when it is pressed |
| `droplet` | `'drop'` | `drop`, `teardrop`, `solid`, `ring` or `bubbles` |
| `glossy` | `true` | Waves, and liquid that pools at one end. `false` gives still, even color |
| `color` | By type | Any CSS color. The liquid, tint and icon are mixed from it |
| `icon` | By type | Text such as an emoji, or an element |
| `className` | | Class names for the toast |
| `closeButton` | `true` | Shows the close button |
| `closeLabel` | `'Dismiss'` | What screen readers call the close button |
| `pauseOnHover` | `true` | Stops the timer while the pointer is over the toast |
| `id` | | Showing a toast with the id of an open one changes that one instead |
| `max` | `5` | Most toasts in the corners at once. The rest wait. `0` removes the limit. For the constructor only |

**Messages are plain text.** HTML in a string shows up as written, so text from users is safe. For anything richer, pass an element:

```js
const link = document.createElement('a');
link.href = '/orders/12';
link.textContent = 'View order 12';
toast.success('Order placed', { description: link });
```

## Methods

| Method | What it does |
|---|---|
| `show(message, options)` | Shows a toast and returns it |
| `success`, `error`, `warning`, `info`, `loading` | The same, with the type set |
| `promise(promise, messages, options)` | Shows a loading toast that turns into the result. Leave out `success` or `error` to close the toast instead |
| `hide(toast)` | Closes a toast. Takes what `show()` returned, or an `id` |
| `destroy()` | Removes every toast this notifier made |

A toast has `element`, `id`, `update(changes)` and `close()`.

## Theme

Set CSS variables on the page, a section, or a class you pass as `className`.

```css
:root {
  --jtn-surface: #fff8e7;
  --jtn-text: #3b2f1e;
  --jtn-success: #2f9e44;
}
```

| Variable | Light | Dark |
|---|---|---|
| `--jtn-surface` | `#ffffff` | `#23272e` |
| `--jtn-text` | `#1b1f24` | `#f1f3f5` |
| `--jtn-success`, `--jtn-error`, `--jtn-warning`, `--jtn-info`, `--jtn-neutral` | `#12b886`, `#f4483c`, `#ffab00`, `#3b82f6`, `#8593a6` | Same |
| `--jtn-radius` | `14px` | Same |
| `--jtn-width` | `360px` | Same |
| `--jtn-inset` | `16px`, the space between a stack and the edge of the screen | Same |
| `--jtn-z-index` | `1000` | Same |
| `--jtn-shadow` | `0 6px 20px rgb(20 28 38 / .14)` | `0 6px 20px rgb(0 0 0 / .45)` |

Every other shade is mixed from these.

**Dark mode** follows your page's own `color-scheme`, so a site without one always gets light toasts. If your site switches with a class, add one line:

```css
.dark { color-scheme: dark; }
```

## Events

Both events start at the toast's element and reach the document.

```js
document.addEventListener('toastOpened', (e) => console.log(e.detail.toast.id));
document.addEventListener('toastClosed', (e) => console.log(e.detail.toast.id));
```

## Accessibility

- Messages are read out by screen readers, errors straight away, and toasts never take keyboard focus.
- Escape closes every open toast. On touch screens, swipe one sideways.
- The timer stops while the pointer or keyboard is on a toast, or the page is in the background.
- With reduced motion on, nothing moves, but the timer still runs.
- Text has at least 4.5:1 contrast and icons at least 3:1 with the built-in colors, in light and dark.

If you change the colors, check the contrast again.

## Browser support

Chrome and Edge 111, Safari 16.4, Firefox 113, and later. Dark toasts need `light-dark()`, which arrived in Chrome and Edge 123, Safari 17.5 and Firefox 120. Earlier versions show light toasts.

It is safe to import and create on a server. Toasts only show in the browser.

## Development

```bash
npm install
npm run build
npm test
```

The build also puts the library inside the demo page, `docs/index.html`.

## License

MIT
