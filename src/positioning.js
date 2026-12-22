export const anchorSides = ['top', 'bottom', 'left', 'right'];

const OPPOSITE = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
const GAP = 8; // Between the anchor and the toast
const EDGE = 8; // Smallest distance from the top and bottom of the viewport
const DROPLET = 12;

const clamp = (value, min, max) => Math.max(min, Math.min(value, Math.max(min, max)));

/**
 * Works out where an anchored toast goes. It uses the wanted side if there is room,
 * then the opposite side, then any side that fits.
 */
export function calculatePosition(toast, anchor, wantedSide = 'top', safeMargin = 20) {
    const element = typeof anchor === 'function' ? anchor() : anchor;
    const rect = element.getBoundingClientRect();
    const viewWidth = window.innerWidth;
    // The visual viewport shrinks when a software keyboard is open
    const viewHeight = Math.min(window.innerHeight, window.visualViewport?.height ?? Infinity);
    // Not getBoundingClientRect: the opening animation scales the toast
    const width = toast.offsetWidth;
    const height = toast.offsetHeight;
    const isMobile = viewWidth <= 768;

    const spare = {
        top: rect.top - height - GAP - EDGE,
        bottom: viewHeight - rect.bottom - height - GAP - EDGE,
        left: rect.left - width - GAP - safeMargin,
        right: viewWidth - rect.right - width - GAP - safeMargin
    };

    // Small screens center the toast, so it can only go above or below
    const allowed = isMobile ? ['top', 'bottom'] : anchorSides;
    const side = [wantedSide, OPPOSITE[wantedSide], ...anchorSides]
        .find((name) => allowed.includes(name) && spare[name] >= 0)
        || (spare.top > spare.bottom ? 'top' : 'bottom');

    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const vertical = side === 'top' || side === 'bottom';
    let top;
    let left;

    if (vertical) {
        top = side === 'top' ? rect.top - height - GAP : rect.bottom + GAP;
        left = isMobile
            ? (viewWidth - width) / 2
            : clamp(centerX - width / 2, safeMargin, viewWidth - width - safeMargin);
    } else {
        left = side === 'left' ? rect.left - width - GAP : rect.right + GAP;
        top = clamp(centerY - height / 2, EDGE, viewHeight - height - EDGE);
    }

    // Keep the droplet in line with the anchor, but clear of the rounded corners
    const offset = vertical ? centerX - left : centerY - top;
    const length = vertical ? width : height;

    return {
        top,
        left,
        dropletPoint: OPPOSITE[side],
        dropletOffset: clamp(offset - DROPLET / 2, DROPLET, length - DROPLET * 2)
    };
}
