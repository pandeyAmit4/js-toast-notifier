# js-toast-notifier 2.0: droplet design

Decided 22 December 2026. The live preview is on the [demo page](../../docs/index.html), which switches between 2.0 and 1.x. Its code is inside that page, in the `toast-2-css` and `toast-2-js` blocks, and that is the version to build from. [prototype.html](prototype.html) is the earlier draft, kept because its button can be dragged to test edges. Neither is the released library.

## The idea

The toast is the droplet. Its outline grows a tip that points at the anchor, and the liquid inside it drains as the timer runs. That replaces the arrow and the progress bar. The rest of the toast stays neutral, so the liquid is the only colour.

Nothing sits on top of the toast. An earlier version drew the droplet as a badge with its own edge, and it looked stuck on.

## Rules

**Droplet**
- Toast and tip are one outline, with one edge and one shadow. The script works it out from the toast's size (`outline()` in the preview).
- The liquid is clipped to that outline and fades into the surface. It never has an edge of its own.
- In a corner it pools at the start of the toast. Above or below an anchor it pools along the edge and into the tip. Beside an anchor, the whole end of the toast narrows to the tip.
- The fill level is the timer. The toast closes when the drain ends, so the two can't disagree.
- No timeout: the level stays full. Loading: the level rises and falls, with no icon.
- A loading toast turns into its result in place. It is never closed and replaced.

**Layout**
- Corner toasts share one width: 360px, or the screen width less 32px.
- Stacks on the same edge never overlap. Where they would meet, the later one moves past the earlier one. Below 520px, they all line up down the middle.
- Anchored toasts fit their text, up to 300px.
- A toast holds a title, an optional description, one optional action and a close button.
- With a description, the action goes under the text. Without one, it sits beside the title.

**Anchoring**
- Use the preferred side, then its opposite, then any side with room.
- Near a screen edge the toast slides along and the droplet keeps pointing at the anchor.
- The toast stays 8px from screen edges.

**Motion**
- Anchored toasts grow out of the anchor and shrink back into it. Corner toasts rise 12px.
- Hover or keyboard focus pauses the drain.
- With reduced motion nothing moves, but the timer still runs.

**Accessibility**
- A toast never takes focus. Messages go to one live region that is always on the page.
- Icons have at least 3:1 contrast on both the full and drained droplet; text has at least 4.5:1.
- On touch screens, buttons are at least 44px.

## Droplet styles

Set with `droplet`, for one toast or in the constructor.

| Style | Looks like | Timer | Lowest icon contrast |
|---|---|---|---|
| `drop` (default) | Soft liquid with a short, rounded tip | Liquid drains | 4.36:1 |
| `teardrop` | Soft liquid with a long, fine tip. In a corner, a tail runs along the bottom | Liquid drains | 4.36:1 |
| `solid` | Vivid liquid. Dark icon in light mode, white in dark mode | Liquid drains | 4.41:1 |
| `ring` | No liquid. The toast's own edge is coloured | Edge unwinds from the tip | 8.57:1 |
| `bubbles` | A rounded bulge, fizz in the liquid and two beads leading to the anchor | Liquid drains | 4.36:1 |

**Glossy or flat.** `glossy` is on by default, for one toast or in the constructor. `glossy: false` keeps the shape, colors and timer but removes the fades and waves, so the liquid is a flat strip with a straight level. `ring` looks the same either way.

A very dark custom `color` can make the `solid` icon hard to see.

## Theming

Theming is CSS only. There is no theme code or theme data in the JavaScript.

| Variable | Light | Dark |
|---|---|---|
| `--jtn-surface` | `#ffffff` | `#23272e` |
| `--jtn-text` | `#1b1f24` | `#f1f3f5` |
| `--jtn-success` | `#12b886` | same |
| `--jtn-error` | `#f4483c` | same |
| `--jtn-warning` | `#ffab00` | same |
| `--jtn-info` | `#3b82f6` | same |
| `--jtn-neutral` | `#8593a6` | same |
| `--jtn-radius` | `14px` | same |
| `--jtn-width` | `360px` | same |
| `--jtn-shadow` | `0 6px 20px rgb(20 28 38 / .14)` | `0 6px 20px rgb(0 0 0 / .45)` |

Every other shade (secondary text, borders, droplet tint, fill and icon) is mixed from these with `color-mix()`.

```css
/* Whole site */
:root { --jtn-surface: #fff8e7; --jtn-text: #3b2f1e; --jtn-success: #2f9e44; }

/* One kind of toast, using the className option */
.billing-toast { --jtn-surface: #0f2747; --jtn-text: #eaf2ff; }
```

```js
// One toast: recolours the droplet
toast.success('Upgraded to Pro', { color: '#c800c8' });
```

**Light and dark.** Defaults use `light-dark()`, which follows the page's own `color-scheme`. A site that doesn't declare one always gets light toasts. A site that switches with a class adds one line: `.dark { color-scheme: dark; }`.

**Moving from 1.x**

| 1.x | 2.0 |
|---|---|
| `theme: 'dark'` | `color-scheme: dark` on the page |
| `theme: { backgroundColor, textColor }` | `--jtn-surface`, `--jtn-text` |
| `theme: { iconColor }`, `progressColor`, `progressBackground` | `color`, or the type's variable |
| `progressHeight` | Removed; the droplet is the timer |
| `customClass` | `className` |

**Browser support.** `light-dark()` needs Chrome 123, Safari 17.5 or Firefox 120. Older browsers need a fallback, which is still to be decided.

## Types

`success`, `error`, `warning`, `info`, `loading` and `neutral` (the default). The other types in 1.x are removed; the migration guide maps each one to a type or a custom colour.

## Checked in Chrome

| Check | Result |
|---|---|
| Anchoring: 3 tip shapes, 4 sides, 25 anchor positions, 3 message lengths, at 1280x800 and 360x640 | 1,800 of 1,800 on screen, clear of the anchor and pointing at it |
| Lowest icon contrast | 6.28:1 light, 4.36:1 dark |
| Lowest text contrast, with liquid behind it | 7.05:1 light, 5.34:1 dark |
| Lowest close button contrast | 4.14:1 light, 3.85:1 dark |
| Toasts in 6 positions at once, at 340 to 1400px wide | No overlaps |
| Custom type colours: 216 on each of 4 light and dark themes | Icon contrast never below 3.31:1 |
| Overrides on the page, a section, a class or one toast | Work in light and dark |
| Focus kept, pause on focus, loading to result, timer with reduced motion | Pass |

Not checked yet: Firefox, Safari, screen readers, Windows high contrast, right-to-left pages, and anchors inside scrolling containers.

## Release plan

1. **Safety net.** Browser tests for the 1.x bugs, CI, changelog and git tags. Ship the non-breaking fixes as 1.0.15.
2. **Core.** TypeScript, plain-text messages by default, `show()` returns a handle, one lifecycle for queue, timers and cleanup.
3. **Droplet and anchoring.** Port the preview onto the core and cover the unchecked items above.
4. **Features.** `toast.promise()`, actions, update by `id`, swipe to dismiss.
5. **Release.** Migration guide, demo page moved from the preview to the released code, size limit in CI, then `2.0.0-beta`.

Open question: whether 2.0 also ships a `classic` theme with the 1.x solid colours.
