export default ToastNotifier;
export class ToastNotifier {
    /** @param {any} [options] */
    constructor(options?: any);
    options: any;
    toasts: Set<any>;
    containers: Set<any>;
    toastQueue: any[];
    anchoredToasts: Map<any, any>;
    container: Element;
    handleKeyDown(e: any): void;
    _useContainer(options: any): Element;
    _isFull(): boolean;
    processQueue(): void;
    _showToast(message: any, options: any): Promise<HTMLDivElement>;
    /**
     * Resolves with the toast element once it is on the page. That is straight away,
     * unless maxConcurrentToasts is reached and the toast has to wait its turn.
     * @param {any} message
     * @param {any} [options]
     * @returns {Promise<HTMLElement | null> | null}
     */
    show(message: any, options?: any): Promise<HTMLElement | null> | null;
    handleAnchoredToast(toast: any, options: any, side: any): void;
    setupScrollAndResizeListeners(): void;
    _scrollListener: () => void;
    _resizeListener: () => void;
    setupSwipe(toast: any): void;
    setupToastEvents(toast: any, options: any): void;
    setupToastTimer(toast: any, options: any): void;
    /**
     * @param {any} message
     * @param {any} [options]
     */
    success(message: any, options?: any): Promise<HTMLElement>;
    /**
     * @param {any} message
     * @param {any} [options]
     */
    error(message: any, options?: any): Promise<HTMLElement>;
    /**
     * @param {any} message
     * @param {any} [options]
     */
    info(message: any, options?: any): Promise<HTMLElement>;
    /**
     * @param {any} message
     * @param {any} [options]
     */
    warning(message: any, options?: any): Promise<HTMLElement>;
    /**
     * Closes a toast. Takes the toast element, or the promise show() returned.
     * @param {any} toast
     */
    hide(toast: any): void;
    _dispatch(name: any, toast: any, detail: any): void;
    _dispose(toast: any): void;
    cleanupListenersIfNeeded(): void;
    destroy(): void;
}
