/**
 * @file
 * Paragraphs Bundles: one lifecycle for every front-end widget.
 *
 * A bundle hands its widget setup to attachWidgets() and assigns the returned
 * object to its own Drupal.behaviors key. Each widget root gets one
 * AbortController; every listener the setup adds with `{ signal }` is removed
 * when the root is detached on unload, and nothing else has to be undone by
 * hand.
 *
 * This file owns the widget lifecycle and two small helpers every bundle
 * shares: debounce(), whose pending call is dropped when the widget's signal
 * aborts, and cssUrl(), which writes a URL into a CSS url() value safely. A
 * bundle or pattern never keeps its own AbortController, debounce or url()
 * escaping.
 *
 * Browser APIs: AbortController and the `signal` option of addEventListener
 * (https://developer.mozilla.org/en-US/docs/Web/API/AbortController),
 * IntersectionObserver
 * (https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver).
 *
 * Filename:     pb-widget.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 * @param {Function} once
 *   Core's once() library; runs a setup once per element.
 */

((Drupal, once) => {
  Drupal.paragraphsBundles = Drupal.paragraphsBundles || {};

  /**
   * Runs a widget's setup, keeping one broken root from stopping the others.
   *
   * The error is rethrown asynchronously by Drupal.throwError, so it still
   * reaches the console instead of being swallowed.
   *
   * @param {Function} setup
   *   The widget setup, called as setup(root, signal).
   * @param {HTMLElement} root
   *   The widget root.
   * @param {AbortController} controller
   *   The root's controller.
   */
  const run = (setup, root, controller) => {
    if (controller.signal.aborted) {
      return;
    }
    try {
      setup(root, controller.signal);
    } catch (error) {
      Drupal.throwError(error);
    }
  };

  /**
   * Builds the behavior object for one kind of widget.
   *
   * @param {object} options
   *   The widget description.
   * @param {string} options.onceId
   *   The once() id. Keep the id the bundle used before, so a root is never
   *   set up twice.
   * @param {string|Element} options.selector
   *   The selector of the widget roots, or one root element (core's once()
   *   accepts an Element as well as a selector string).
   * @param {Function} options.setup
   *   Called once per root as setup(root, signal). Pass `signal` to every
   *   addEventListener, observer and timer clean-up the widget creates. State
   *   that is not a listener (inline styles, classes, attributes, moved nodes)
   *   is restored in a handler for the signal's 'abort' event:
   *   `signal.addEventListener('abort', restore, { once: true })`.
   * @param {boolean} [options.lazy=false]
   *   Defer setup until the root comes near the viewport.
   * @param {string} [options.rootMargin='200px']
   *   How near, for a lazy widget.
   *
   * @return {Drupal~behavior}
   *   The object to assign to the bundle's Drupal.behaviors key.
   */
  Drupal.paragraphsBundles.attachWidgets = ({
    onceId,
    selector,
    setup,
    lazy = false,
    rootMargin = '200px',
  }) => {
    /** @type {WeakMap<HTMLElement, AbortController>} */
    const controllers = new WeakMap();

    return {
      attach(context) {
        once(onceId, selector, context).forEach((root) => {
          const controller = new AbortController();
          controllers.set(root, controller);

          if (!lazy) {
            run(setup, root, controller);
            return;
          }

          const observer = new IntersectionObserver(
            (entries) => {
              if (entries.some((entry) => entry.isIntersecting)) {
                observer.disconnect();
                run(setup, root, controller);
              }
            },
            { rootMargin },
          );
          observer.observe(root);
          controller.signal.addEventListener(
            'abort',
            () => observer.disconnect(),
            { once: true },
          );
        });
      },

      detach(context, settings, trigger) {
        if (trigger !== 'unload') {
          return;
        }
        once.remove(onceId, selector, context).forEach((root) => {
          controllers.get(root)?.abort();
          controllers.delete(root);
        });
      },
    };
  };

  /**
   * Debounces a function; the pending call is dropped when signal aborts.
   *
   * @param {Function} func
   *   The function to debounce.
   * @param {number} delay
   *   Delay in milliseconds.
   * @param {AbortSignal} signal
   *   The widget's signal. Once it aborts, the pending call is cleared and
   *   later calls do nothing.
   *
   * @return {Function}
   *   The debounced function.
   */
  Drupal.paragraphsBundles.debounce = (func, delay, signal) => {
    let timer;
    signal.addEventListener('abort', () => clearTimeout(timer), {
      once: true,
    });
    return (...args) => {
      clearTimeout(timer);
      if (signal.aborted) {
        return;
      }
      timer = setTimeout(() => func(...args), delay);
    };
  };

  /**
   * Builds a CSS url() value with the URL as a quoted string.
   *
   * Twig escapes a data attribute for HTML; the dataset value is the plain
   * URL again, so a quote, backslash, bracket or space in it would end an
   * unquoted url(). A double quote, a backslash and line breaks are written as
   * CSS hex escapes inside the quoted string
   * (https://www.w3.org/TR/css-syntax-3/#consume-string-token).
   *
   * @param {string} url
   *   The image URL.
   *
   * @return {string}
   *   The url() value.
   */
  Drupal.paragraphsBundles.cssUrl = (url) =>
    `url("${url.replace(
      /["\\\n\r\f]/g,
      (character) => `\\${character.codePointAt(0).toString(16)} `,
    )}")`;
})(Drupal, once);
