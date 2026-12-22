# Moving from 1.x to 2.0

2.0 is a rewrite with a new design. Most calls such as `toast.success('Saved')` work as they are. This page lists what doesn't.

1.x stays on npm. To keep it, install `js-toast-notifier@1`.

## Check these first

**Messages are plain text.** 1.x treated them as HTML. In 2.0, `'<b>Saved</b>'` shows the tags. Pass an element instead:

```js
// 1.x
toast.show('<a href="/orders/12">View order</a>');

// 2.0
const link = document.createElement('a');
link.href = '/orders/12';
link.textContent = 'View order';
toast.show(link);
```

If you escaped text for 1.x, stop doing that, or people will see `&amp;`.

**`show()` returns the toast, not a promise.** `await` still works, but you get an object with `element`, `id`, `update()` and `close()`:

```js
// 1.x
const saving = await toast.show('Saving…', { timeout: 0 });
toast.hide(saving);
toast.success('Saved');

// 2.0
const saving = toast.loading('Saving…');
saving.update({ type: 'success', title: 'Saved' });
```

Where you used the toast as an element, use `saving.element`.

**Toasts open at the bottom right.** 1.x used the top right. To keep that: `new ToastNotifier({ position: 'top-right' })`.

**Importing no longer sets `window.ToastNotifier`.** Only the script tag version does.

## Styles

```js
// 1.x
import 'js-toast-notifier/dist/toast.css';

// 2.0. The old path still works
import 'js-toast-notifier/style.css';
```

The SCSS file is gone. Class names all start with `jtn-`, so CSS written for `.toast`, `.toast-progress` or `.toast-close` no longer applies. Use `className` and the [variables](https://github.com/pandeyAmit4/js-toast-notifier#theme).

## Options

| 1.x | 2.0 |
|---|---|
| `showCloseButton` | `closeButton` |
| `maxConcurrentToasts` | `max` |
| `customClass` | `className` |
| `preferredAnchorPosition` | `position` |
| `position: 'top'` or `'bottom'` without an anchor | `'top-center'` or `'bottom-center'`. The old names still work |
| `position: 'left'` or `'right'` without an anchor | Removed. Use a corner |
| `theme: 'dark'` | `color-scheme: dark` in your CSS |
| `theme: { backgroundColor, textColor }` | `--jtn-surface` and `--jtn-text` |
| `theme: { iconColor }` | `color` |
| `theme: { boxShadow }` | `--jtn-shadow` |
| `icon` as HTML | `icon` as text or an element |
| `customContainerClass` | Removed. Use `--jtn-inset`, `--jtn-width` and `--jtn-z-index` |
| `animationClass` | Removed. Use `className` and your own CSS |
| `showProgress`, `progressHeight`, `progressColor`, `progressBackground` | Removed. The droplet is the timer |
| `safeMargin` | Removed. Anchored toasts stay 8px from the edge of the screen |
| `role`, `aria-live` | Removed. Errors are read out straight away, and the rest politely |

## Types

| 1.x | 2.0 |
|---|---|
| `default` | `neutral` |
| `positive`, `successLight` | `success` |
| `negative`, `errorLight` | `error` |
| `infoLight`, `warningLight` | `info`, `warning` |
| `highContrast` | `neutral`, with `--jtn-surface: #111827` and `--jtn-text: #ffffff` on a class |
| `accentBlue`, `accentPink`, `accentPurple`, `accentTeal` | `color: '#2563eb'`, `'#db2777'`, `'#7c3aed'`, `'#0f766e'` |

A type that 2.0 doesn't know shows as `neutral`.

## Events

`e.detail.toast` is now the toast object. For its element, use `e.detail.toast.element` or `e.target`. `e.detail.message` and `e.detail.options` are gone.

## Behavior

- Enter and Space no longer close a toast that has focus. Use the close button or Escape.
- The timer also stops while the keyboard is on a toast, or the page is in the background.
- Swiping sideways closes any toast, not only anchored ones.

## Browsers

2.0 needs Chrome or Edge 111, Safari 16.4 or Firefox 113. If you support older ones, stay on 1.x.
