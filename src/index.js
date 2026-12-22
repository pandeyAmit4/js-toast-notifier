import { getOrCreateContainer } from "./toast-container"
import { createToast } from "./toast";
import { positions, notificationTypes } from "./constants";
import { calculatePosition, anchorSides } from "./positioning";
import "./styles/toast.scss"

const isServer = () => typeof window === 'undefined';

class ToastNotifier {
  /** @param {any} [options] */
  constructor(options) {
    if (isServer()) {
      return;
    }

    this.options = Object.assign({
      position: positions.TOP_RIGHT,
      timeout: 5000,
      theme: "light",
      showCloseButton: true,
      pauseOnHover: true,
      preferredAnchorPosition: 'top',
      maxConcurrentToasts: 5,
      safeMargin: 20,
      icon: null,
      animationClass: null
    }, options || {});

    this.toasts = new Set(); // Every open toast, whatever its position
    this.containers = new Set();
    this.toastQueue = [];
    this.anchoredToasts = new Map();
    this.container = this._useContainer(this.options);
    this.handleKeyDown = this.handleKeyDown.bind(this);

    document.addEventListener("keydown", this.handleKeyDown);
  }

  _useContainer(options) {
    const container = getOrCreateContainer(options.position, options.customContainerClass);
    this.containers.add(container);
    return container;
  }

  // Anchored toasts sit next to their element, so they don't take a place in the stack
  _isFull() {
    const { maxConcurrentToasts } = this.options;
    return maxConcurrentToasts > 0 && this.toasts.size - this.anchoredToasts.size >= maxConcurrentToasts;
  }

  processQueue() {
    while (this.toastQueue.length > 0 && !this._isFull()) {
      const { message, options, resolve } = this.toastQueue.shift();
      resolve(this._showToast(message, options));
    }
  }

  async _showToast(message, options) {
    const toastOptions = Object.assign({}, this.options, options || {});
    const toast = createToast(message, toastOptions);

    if (toastOptions.icon) {
      toast.querySelector('.toast-content').insertAdjacentHTML(
        'afterbegin',
        `<span class="toast-custom-icon">${toastOptions.icon}</span>`
      );
    }

    toast._notifier = this;
    // Runs if something else takes the toast off the page
    toast._cleanup = () => {
      if (!toast.isConnected) this._dispose(toast);
    };

    if (toastOptions.anchor) {
      const own = options || {};
      const side = [own.position, own.preferredAnchorPosition, this.options.position, this.options.preferredAnchorPosition]
        .find((value) => anchorSides.includes(value));
      this.handleAnchoredToast(toast, toastOptions, side);
    } else {
      this.container = this._useContainer(toastOptions);
      this.container.appendChild(toast);
    }
    this.toasts.add(toast);

    // Force reflow to ensure animation plays
    void toast.offsetHeight;

    if (toastOptions.animationClass) {
      toast.classList.add(toastOptions.animationClass);
    }

    this.setupToastEvents(toast, toastOptions);
    this._dispatch('toastOpened', toast, { toast, message, options: toastOptions });
    return toast;
  }

  /**
   * Resolves with the toast element once it is on the page. That is straight away,
   * unless maxConcurrentToasts is reached and the toast has to wait its turn.
   * @param {any} message
   * @param {any} [options]
   * @returns {Promise<HTMLElement | null> | null}
   */
  show(message, options) {
    if (isServer()) return null;

    if (!options?.anchor && this._isFull()) {
      return new Promise((resolve) => {
        this.toastQueue.push({ message, options, resolve });
      });
    }

    return this._showToast(message, options);
  }

  handleAnchoredToast(toast, options, side) {
    document.body.appendChild(toast);

    const updatePosition = () => {
      const coords = calculatePosition(toast, options.anchor, side, options.safeMargin);
      Object.assign(toast.style, {
        position: "fixed",
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        margin: '0',
        overflow: 'visible'
      });

      const droplet = toast.querySelector('.toast-droplet');
      if (droplet) {
        droplet.setAttribute('data-point', coords.dropletPoint);
        toast.style.setProperty('--droplet-left', `${coords.dropletOffset}px`);
        toast.style.setProperty('--droplet-top', `${coords.dropletOffset}px`);
      }
    };

    updatePosition();
    this.anchoredToasts.set(toast, { updatePosition });
    this.setupScrollAndResizeListeners();
    this.setupSwipe(toast);
  }

  setupScrollAndResizeListeners() {
    if (!this._scrollListener) {
      this._scrollListener = () => {
        this.anchoredToasts.forEach(({ updatePosition }) => updatePosition());
      };
      window.addEventListener('scroll', this._scrollListener, { passive: true });
    }

    if (!this._resizeListener) {
      this._resizeListener = () => {
        this.anchoredToasts.forEach(({ updatePosition }) => updatePosition());
      };
      window.addEventListener('resize', this._resizeListener, { passive: true });
    }
  }

  setupSwipe(toast) {
    if (!('ontouchstart' in window)) return;
    let startX = 0;

    toast.addEventListener('touchstart', (e) => {
      startX = e.touches[0].clientX;
    }, { passive: true });

    toast.addEventListener('touchmove', (e) => {
      const deltaX = e.touches[0].clientX - startX;
      if (Math.abs(deltaX) > 50) {
        e.preventDefault();
        toast.style.transform = `translateX(${deltaX}px)`;
      }
    }, { passive: false });

    toast.addEventListener('touchend', (e) => {
      const deltaX = e.changedTouches[0].clientX - startX;
      if (Math.abs(deltaX) > 100) {
        toast.style.transform = `translateX(${deltaX > 0 ? '100%' : '-100%'})`;
        this.hide(toast);
      } else {
        toast.style.transform = '';
      }
    });
  }

  setupToastEvents(toast, options) {
    toast.querySelector('.toast-close')?.addEventListener('click', () => this.hide(toast));

    toast.addEventListener('keydown', (e) => {
      // Only when the toast itself has focus, so links and buttons inside it still work
      if (e.target === toast && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        this.hide(toast);
      }
    });

    requestAnimationFrame(() => {
      if (!toast._closing) toast.classList.add("toast-show");
    });

    if (options.timeout) {
      this.setupToastTimer(toast, options);
    }
  }

  setupToastTimer(toast, options) {
    let timeLeft = options.timeout;
    let startTime;
    let timeoutId = null;

    const startTimer = () => {
      if (timeoutId !== null || toast._closing) return;
      startTime = Date.now();
      timeoutId = setTimeout(() => this.hide(toast), timeLeft);
      toast._updateProgress?.(false);
    };

    const pauseTimer = () => {
      if (timeoutId === null) return;
      clearTimeout(timeoutId);
      timeoutId = null;
      timeLeft = Math.max(0, timeLeft - (Date.now() - startTime));
      toast._updateProgress?.(true);
    };

    if (options.pauseOnHover) {
      toast.addEventListener("mouseenter", pauseTimer);
      toast.addEventListener("mouseleave", startTimer);
    }

    toast._stopTimer = pauseTimer;
    startTimer();
  }

  /**
   * @param {any} message
   * @param {any} [options]
   */
  success(message, options) {
    return this.show(message, Object.assign({}, options, { type: notificationTypes.SUCCESS }));
  }

  /**
   * @param {any} message
   * @param {any} [options]
   */
  error(message, options) {
    return this.show(message, Object.assign({}, options, { type: notificationTypes.ERROR }));
  }

  /**
   * @param {any} message
   * @param {any} [options]
   */
  info(message, options) {
    return this.show(message, Object.assign({}, options, { type: notificationTypes.INFO }));
  }

  /**
   * @param {any} message
   * @param {any} [options]
   */
  warning(message, options) {
    return this.show(message, Object.assign({}, options, { type: notificationTypes.WARNING }));
  }

  /**
   * Closes a toast. Takes the toast element, or the promise show() returned.
   * @param {any} toast
   */
  hide(toast) {
    if (!toast || isServer()) return;
    if (typeof toast.then === 'function') {
      toast.then((element) => this.hide(element));
      return;
    }
    if (toast._notifier && toast._notifier !== this) {
      toast._notifier.hide(toast);
      return;
    }
    if (toast._closing || !this.toasts.has(toast)) return;

    toast._closing = true;
    toast._stopTimer?.();
    toast.classList.remove("toast-show");
    this._dispatch('toastClosed', toast, { toast });

    // A timer rather than transitionend, which never fires if nothing was animating
    toast._removeTimer = setTimeout(() => this._dispose(toast), transitionTime(toast));
  }

  _dispatch(name, toast, detail) {
    const event = new CustomEvent(name, { detail });
    toast.dispatchEvent(event);
    document.dispatchEvent(event);
  }

  _dispose(toast) {
    if (!this.toasts.delete(toast)) return;
    toast._closing = true;
    toast._stopTimer?.();
    clearTimeout(toast._removeTimer);
    toast.remove();
    this.anchoredToasts.delete(toast);
    this.cleanupListenersIfNeeded();
    this.processQueue();
  }

  handleKeyDown(e) {
    if (e.key === "Escape") {
      Array.from(this.toasts).forEach((toast) => this.hide(toast));
    }
  }

  cleanupListenersIfNeeded() {
    if (this.anchoredToasts.size === 0) {
      if (this._scrollListener) {
        window.removeEventListener('scroll', this._scrollListener);
        this._scrollListener = null;
      }
      if (this._resizeListener) {
        window.removeEventListener('resize', this._resizeListener);
        this._resizeListener = null;
      }
    }
  }

  destroy() {
    if (isServer()) return;
    document.removeEventListener("keydown", this.handleKeyDown);
    this.toastQueue.splice(0).forEach(({ resolve }) => resolve(null));
    Array.from(this.toasts).forEach((toast) => this._dispose(toast));
    // Containers are shared, so keep any that still hold another instance's toasts
    this.containers.forEach((container) => {
      if (!container.querySelector('.toast')) container.remove();
    });
    this.containers.clear();
  }
}

function transitionTime(element) {
  const { transitionDuration, transitionDelay } = getComputedStyle(element);
  const longest = (value) => Math.max(...value.split(',').map((part) => parseFloat(part) || 0));
  return (longest(transitionDuration) + longest(transitionDelay)) * 1000;
}

// Export both as default and named export
export { ToastNotifier };
export default ToastNotifier;

// Add this line to expose ToastNotifier globally when used via CDN
if (typeof window !== 'undefined') {
  window.ToastNotifier = ToastNotifier;
}
