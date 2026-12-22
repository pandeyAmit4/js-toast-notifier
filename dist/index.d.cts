export type ToastType = "success" | "error" | "warning" | "info" | "loading" | "neutral";
export type Droplet = "drop" | "teardrop" | "solid" | "ring" | "bubbles";
/** Where a stack of toasts sits on the screen */
export type Corner = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
/** Which side of its anchor a toast sits on */
export type Side = "top" | "right" | "bottom" | "left";
/** Text, or an element you have built yourself. Strings are never treated as HTML */
export type Content = string | Element;
export interface ToastAction {
    label: string;
    /** Runs after the toast closes */
    onClick?: () => void;
}
export interface ToastOptions {
    /** Default: `'neutral'` */
    type?: ToastType;
    /** A second line, under the message */
    description?: Content;
    /** The element to attach to, or a function that returns it */
    anchor?: Element | null | (() => Element | null | undefined);
    /** A corner of the screen, or with an anchor, the side to use when there is room. Default: `'bottom-right'`, or `'top'` with an anchor */
    position?: Corner | Side;
    /** Milliseconds before it closes. `0` keeps it open. Default: `5000` */
    timeout?: number;
    /** One button beside or under the message */
    action?: ToastAction;
    /** The droplet's style. Default: `'drop'` */
    droplet?: Droplet;
    /** Waves, and liquid that pools at one end. `false` gives still, even color. Default: `true` */
    glossy?: boolean;
    /** Any CSS color. The liquid, tint and icon are mixed from it */
    color?: string;
    /** Replaces the type's icon: text such as an emoji, or an element */
    icon?: Content;
    /** Class names for the toast */
    className?: string;
    /** Default: `true` */
    closeButton?: boolean;
    /** What screen readers call the close button. Default: `'Dismiss'` */
    closeLabel?: string;
    /** Stop the timer while the pointer is over the toast. Default: `true` */
    pauseOnHover?: boolean;
    /** Showing a toast with the id of one that is already open changes that one instead */
    id?: string;
}
/** Defaults for every toast from one notifier */
export interface NotifierOptions extends Omit<ToastOptions, "id" | "description" | "anchor"> {
    /** Most toasts in the corners at once. The rest wait. `0` removes the limit. Default: `5` */
    max?: number;
}
/** A toast you have shown */
export interface Toast {
    /** Its element. Not available when rendering on a server */
    readonly element: HTMLElement;
    readonly id: string | undefined;
    /** Changes the toast in place, and starts its timer again. `title` is the message */
    update(changes: ToastOptions & {
        title?: Content;
    }): void;
    close(): void;
}
export interface PromiseMessages<T> {
    loading: Content;
    /** Without this, the toast closes when the promise succeeds */
    success?: Content | ((value: T) => Content);
    /** Without this, the toast closes when the promise fails */
    error?: Content | ((reason: unknown) => Content);
}
/** The detail of the `toastOpened` and `toastClosed` events */
export interface ToastEventDetail {
    toast: Toast;
}
declare global {
    interface DocumentEventMap {
        toastOpened: CustomEvent<ToastEventDetail>;
        toastClosed: CustomEvent<ToastEventDetail>;
    }
    interface HTMLElementEventMap {
        toastOpened: CustomEvent<ToastEventDetail>;
        toastClosed: CustomEvent<ToastEventDetail>;
    }
}
export declare class ToastNotifier {
    private options;
    private open;
    private queue;
    private listening?;
    private lives;
    constructor(options?: NotifierOptions);
    /** Shows a toast. If `max` are already open, it waits for one to close */
    show(message: Content, options?: ToastOptions): Toast;
    success(message: Content, options?: ToastOptions): Toast;
    error(message: Content, options?: ToastOptions): Toast;
    warning(message: Content, options?: ToastOptions): Toast;
    info(message: Content, options?: ToastOptions): Toast;
    /** Shows a toast that stays open until you `update()` or `close()` it */
    loading(message: Content, options?: ToastOptions): Toast;
    /**
     * Shows a loading toast that turns into the promise's result.
     * Returns the promise you gave it, so you can still wait for it and handle its errors.
     */
    promise<T>(task: Promise<T> | (() => Promise<T>), messages: PromiseMessages<T>, options?: ToastOptions): Promise<T>;
    /** Closes a toast. Takes what `show()` returned, or the toast's `id` */
    hide(toast: Toast | string | null | undefined): void;
    /** Removes all of this notifier's toasts at once, waiting ones too */
    destroy(): void;
    private isFull;
    private mount;
    private left;
    private listen;
}
export default ToastNotifier;
