/**
 * @file
 * Paragraphs Bundles: one touch swipe for every sliding widget.
 *
 * swipe(element, signal, options) calls options.onSwipe(direction, step) when a
 * finger moves across the element by more than `threshold` pixels. Direction
 * is the way the finger moved: 'left', 'right', 'up' or 'down'. Step is what
 * the move means in reading order: 1 for the next slide, -1 for the previous
 * one. A finger pulls the next slide in from the side it waits on, so on a
 * right-to-left element the next slide is a move to the right.
 *
 * Touch only: a mouse or pen drag never swipes (pointerType must be 'touch'),
 * as with the touch events this replaces. Only the primary pointer counts, so
 * a pinch is not a swipe.
 *
 * No scroll hijack. Nothing calls preventDefault(). The element's CSS
 * touch-action is narrowed so the browser keeps the other axis:
 * - axis 'x': `pan-y pinch-zoom`, the page still scrolls vertically;
 * - axis 'y': `pan-x pinch-zoom`, the page still scrolls horizontally;
 * - axis 'both': touch-action is left alone, so any drag the browser takes
 *   for scrolling ends in pointercancel and is not a swipe.
 * The previous inline value is put back when `signal` aborts.
 *
 * swipe() returns a controller whose setAxis(axis) changes the axis after
 * setup, on the same listeners and the same signal: a hybrid carousel that
 * crosses its breakpoint calls it instead of binding a second swipe. The new
 * axis applies to the next gesture and sets touch-action as above ('both'
 * puts the previous inline value back).
 *
 * The gesture must run mostly along a swiped axis: a mostly vertical drag is
 * not a horizontal swipe, and with axis 'both' the larger movement wins.
 *
 * This file owns the touch swipe for every sliding bundle and pattern: no
 * widget binds touch or pointer swipe listeners of its own.
 *
 * Browser APIs: Pointer events, Baseline widely available
 * (https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events),
 * pointercancel
 * (https://developer.mozilla.org/en-US/docs/Web/API/Element/pointercancel_event),
 * touch-action
 * (https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action).
 *
 * Filename:     pb-swipe.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  Drupal.paragraphsBundles = Drupal.paragraphsBundles || {};

  /**
   * Pixels a finger must travel before a move counts as a swipe.
   */
  const DEFAULT_THRESHOLD = 50;

  /**
   * The touch-action that leaves the browser the axis the widget does not use.
   */
  const TOUCH_ACTION = { x: 'pan-y pinch-zoom', y: 'pan-x pinch-zoom' };

  /**
   * Calls back when a finger swipes across an element.
   *
   * @param {HTMLElement} element
   *   The element that receives the gesture.
   * @param {AbortSignal} signal
   *   The widget's signal; aborting it removes the listeners and restores
   *   touch-action.
   * @param {Object} options
   *   The options.
   * @param {Function} options.onSwipe
   *   Called with 'left', 'right', 'up' or 'down', then 1 (next) or -1
   *   (previous) in the element's reading direction.
   * @param {string} [options.axis]
   *   'x' (default), 'y' or 'both'.
   * @param {number} [options.threshold]
   *   Minimum travel in CSS pixels. Default 50.
   *
   * @return {{setAxis: Function}}
   *   The controller. setAxis(axis) takes 'x', 'y' or 'both'; after `signal`
   *   aborts it does nothing.
   */
  const swipe = (element, signal, options) => {
    if (signal.aborted) {
      return { setAxis() {} };
    }
    let axis = 'x';
    const threshold =
      typeof options.threshold === 'number'
        ? options.threshold
        : DEFAULT_THRESHOLD;

    let pointerId = null;
    let startX = 0;
    let startY = 0;

    const previous = element.style.touchAction;
    const setAxis = (next) => {
      if (signal.aborted) {
        return;
      }
      axis = next || 'x';
      element.style.touchAction = TOUCH_ACTION[axis] || previous;
    };
    setAxis(options.axis);
    signal.addEventListener(
      'abort',
      () => {
        element.style.touchAction = previous;
      },
      { once: true },
    );

    element.addEventListener(
      'pointerdown',
      (event) => {
        if (event.pointerType !== 'touch' || !event.isPrimary) {
          return;
        }
        pointerId = event.pointerId;
        startX = event.clientX;
        startY = event.clientY;
      },
      { signal },
    );

    element.addEventListener(
      'pointerup',
      (event) => {
        if (event.pointerId !== pointerId) {
          return;
        }
        pointerId = null;
        const deltaX = event.clientX - startX;
        const deltaY = event.clientY - startY;
        const horizontal = Math.abs(deltaX) > Math.abs(deltaY);

        if (horizontal && axis !== 'y' && Math.abs(deltaX) > threshold) {
          const rtl = window.getComputedStyle(element).direction === 'rtl';
          const forward = rtl ? deltaX > 0 : deltaX < 0;
          options.onSwipe(deltaX < 0 ? 'left' : 'right', forward ? 1 : -1);
        } else if (
          !horizontal &&
          axis !== 'x' &&
          Math.abs(deltaY) > threshold
        ) {
          options.onSwipe(deltaY < 0 ? 'up' : 'down', deltaY < 0 ? 1 : -1);
        }
      },
      { signal },
    );

    // The browser took the gesture (scroll, zoom, orientation change): drop it.
    element.addEventListener(
      'pointercancel',
      (event) => {
        if (event.pointerId === pointerId) {
          pointerId = null;
        }
      },
      { signal },
    );

    return { setAxis };
  };

  Drupal.paragraphsBundles.swipe = swipe;
})(Drupal);
