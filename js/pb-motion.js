/**
 * @file
 * Paragraphs Bundles: reduced motion and transition timing, in one place.
 *
 * Every bundle that asks whether the visitor wants less motion, or waits for
 * a CSS transition to end, uses these helpers instead of its own copy.
 *
 * This file is the only script that reads prefers-reduced-motion, forces a
 * reflow or times a CSS transition.
 *
 * Browser APIs: matchMedia and its `change` event
 * (https://developer.mozilla.org/en-US/docs/Web/API/MediaQueryList/change_event),
 * transitionend
 * (https://developer.mozilla.org/en-US/docs/Web/API/Element/transitionend_event).
 *
 * Filename:     pb-motion.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  Drupal.paragraphsBundles = Drupal.paragraphsBundles || {};

  const QUERY = '(prefers-reduced-motion: reduce)';

  /**
   * How long past the computed transition the fallback timer waits.
   *
   * A transitionend that never comes (the element was hidden, the tab is in
   * the background, the transition was replaced) must not leave a widget in a
   * half state.
   */
  const FALLBACK_MARGIN_MS = 50;

  /** @type {MediaQueryList|null} */
  let mediaQuery = null;

  /**
   * Returns the one shared reduced-motion media query list.
   *
   * @return {MediaQueryList}
   *   The list for prefers-reduced-motion: reduce.
   */
  const query = () => {
    mediaQuery = mediaQuery || window.matchMedia(QUERY);
    return mediaQuery;
  };

  /**
   * Converts one CSS time value to milliseconds.
   *
   * @param {string} value
   *   A computed time such as `0.3s` or `300ms`.
   *
   * @return {number}
   *   Milliseconds, 0 for anything unparsable.
   */
  const toMs = (value) => {
    const number = parseFloat(value);
    if (Number.isNaN(number)) {
      return 0;
    }
    return value.trim().endsWith('ms') ? number : number * 1000;
  };

  const motion = {
    /**
     * Whether the visitor asked for reduced motion.
     *
     * @return {boolean}
     *   TRUE when prefers-reduced-motion is `reduce`.
     */
    reducedMotion() {
      return query().matches;
    },

    /**
     * Calls back whenever the reduced-motion preference changes.
     *
     * @param {AbortSignal} signal
     *   Removes the listener when aborted (the widget's signal).
     * @param {Function} callback
     *   Called with TRUE when reduced motion is now on.
     */
    onReducedMotionChange(signal, callback) {
      query().addEventListener('change', (event) => callback(event.matches), {
        signal,
      });
    },

    /**
     * Reads a layout property so the browser flushes pending style changes.
     *
     * Without the read, the browser merges the height written before it with
     * the one written after, and the transition never runs.
     *
     * @param {HTMLElement} element
     *   The element to measure.
     *
     * @return {number}
     *   The measured height; callers ignore it.
     */
    forceReflow(element) {
      return element.offsetHeight;
    },

    /**
     * The longest transition on an element, delay included, in milliseconds.
     *
     * CSS repeats the shorter of the duration and delay lists to the length of
     * the longer one, so each pair is read the same way.
     *
     * @param {HTMLElement} element
     *   The element.
     *
     * @return {number}
     *   The longest duration plus delay; 0 when there is no transition.
     */
    transitionMs(element) {
      const style = window.getComputedStyle(element);
      const durations = style.transitionDuration.split(',').map(toMs);
      const delays = style.transitionDelay.split(',').map(toMs);
      const count = Math.max(durations.length, delays.length);
      let longest = 0;
      for (let index = 0; index < count; index++) {
        const total =
          durations[index % durations.length] + delays[index % delays.length];
        longest = Math.max(longest, total);
      }
      return longest;
    },

    /**
     * Calls back once, when a transition on the element ends.
     *
     * Whichever comes first wins: the element's own transitionend for the
     * property, or a timer at the computed transition time plus a margin. A
     * transitionend bubbling up from a child is ignored. Call it after the
     * new value is written, so the computed transition is the one running.
     *
     * @param {HTMLElement} element
     *   The element that transitions.
     * @param {string|null} property
     *   The CSS property to wait for, or NULL for any.
     * @param {AbortSignal|null} signal
     *   Cancels the wait without calling back when aborted.
     * @param {Function} callback
     *   Called once when the transition ends.
     *
     * @return {Function}
     *   Cancels the wait without calling back.
     */
    afterTransition(element, property, signal, callback) {
      const local = new AbortController();
      let timer = 0;

      const cancel = () => {
        window.clearTimeout(timer);
        local.abort();
      };
      const finish = () => {
        if (local.signal.aborted) {
          return;
        }
        cancel();
        callback();
      };

      if (signal?.aborted) {
        return cancel;
      }
      signal?.addEventListener('abort', cancel, {
        once: true,
        signal: local.signal,
      });
      element.addEventListener(
        'transitionend',
        (event) => {
          if (
            event.target === element &&
            (!property || event.propertyName === property)
          ) {
            finish();
          }
        },
        { signal: local.signal },
      );
      timer = window.setTimeout(
        finish,
        motion.transitionMs(element) + FALLBACK_MARGIN_MS,
      );
      return cancel;
    },
  };

  Drupal.paragraphsBundles.motion = motion;
})(Drupal);
