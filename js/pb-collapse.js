/**
 * @file
 * Paragraphs Bundles: collapse and expand a pane, reversible at any moment.
 *
 * CSS owns the motion (css/pb-collapse.css): a height transition on every
 * element marked `data-pb-collapse`. This script only writes the start and
 * target heights and the state. Reopening a pane that is still closing (or
 * the reverse) writes a new target, and the CSS transition carries on from
 * the height the pane has now: no jump, no restart. Every call bumps the
 * pane's generation number, so a late transitionend or fallback timer from an
 * earlier call does nothing.
 *
 * States, in `data-pb-collapse`: closed, opening, open, closing. A closed
 * pane is height 0, `inert` and `aria-hidden="true"`; no display:none and no
 * `hidden`, so scripts that watch `aria-hidden` (the accordion patterns)
 * keep working. An open pane has no inline height, so images or fonts that
 * load later are never clipped.
 *
 * Padding and borders on the pane itself stay visible at height 0; put them
 * on an inner element.
 *
 * This file owns every collapsing pane: no bundle or pattern keeps its own
 * slide-up or slide-down code or timers.
 *
 * Browser APIs: scrollHeight
 * (https://developer.mozilla.org/en-US/docs/Web/API/Element/scrollHeight),
 * the inert property
 * (https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/inert).
 *
 * Filename:     pb-collapse.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  Drupal.paragraphsBundles = Drupal.paragraphsBundles || {};
  const { motion, focus } = Drupal.paragraphsBundles;

  const ATTRIBUTE = 'data-pb-collapse';

  /** @type {WeakMap<HTMLElement, number>} */
  const generations = new WeakMap();

  /** @type {WeakMap<HTMLElement, Function>} */
  const pendingWaits = new WeakMap();

  /**
   * Starts a new call on a pane and cancels the wait of the one before.
   *
   * @param {HTMLElement} pane
   *   The pane.
   *
   * @return {number}
   *   The new generation number.
   */
  const nextGeneration = (pane) => {
    pendingWaits.get(pane)?.();
    pendingWaits.delete(pane);
    const generation = (generations.get(pane) || 0) + 1;
    generations.set(pane, generation);
    return generation;
  };

  /**
   * The height the pane has when fully open, as an inline `height` value.
   *
   * scrollHeight counts content and padding. For a content-box pane the
   * padding is taken off; for a border-box pane the borders are added.
   *
   * @param {HTMLElement} pane
   *   The pane.
   *
   * @return {number}
   *   The open height in pixels.
   */
  const openHeight = (pane) => {
    const style = window.getComputedStyle(pane);
    const px = (value) => parseFloat(value) || 0;
    if (style.boxSizing === 'border-box') {
      return (
        pane.scrollHeight +
        px(style.borderTopWidth) +
        px(style.borderBottomWidth)
      );
    }
    return pane.scrollHeight - px(style.paddingTop) - px(style.paddingBottom);
  };

  /**
   * Waits for the height transition, then finishes if the call is current.
   *
   * @param {HTMLElement} pane
   *   The pane.
   * @param {number} generation
   *   The generation of the call that waits.
   * @param {AbortSignal|null} signal
   *   Cancels the wait.
   * @param {Function} done
   *   Runs when the transition ends and no later call has started.
   */
  const settle = (pane, generation, signal, done) => {
    const cancel = motion.afterTransition(pane, 'height', signal, () => {
      pendingWaits.delete(pane);
      if (generations.get(pane) === generation) {
        done();
      }
    });
    pendingWaits.set(pane, cancel);
  };

  const collapse = {
    /**
     * Puts a pane in its first state without animating.
     *
     * Call it once per pane when the widget is set up. Until then, the
     * bundle's own server-rendered CSS decides whether the pane shows.
     *
     * @param {HTMLElement} pane
     *   The pane.
     * @param {boolean} open
     *   Whether it starts open.
     */
    init(pane, open) {
      nextGeneration(pane);
      pane.style.removeProperty('height');
      pane.setAttribute(ATTRIBUTE, open ? 'open' : 'closed');
      pane.setAttribute('aria-hidden', open ? 'false' : 'true');
      pane.inert = !open;
    },

    /**
     * Expands a pane from the height it has now.
     *
     * @param {HTMLElement} pane
     *   The pane.
     * @param {object} [options]
     *   Options.
     * @param {AbortSignal} [options.signal]
     *   The widget's signal.
     * @param {Function} [options.onDone]
     *   Runs when the pane is fully open.
     */
    open(pane, options = {}) {
      const { signal = null, onDone = null } = options;
      const state = pane.getAttribute(ATTRIBUTE);
      if (state === 'open' || state === 'opening') {
        return;
      }
      const generation = nextGeneration(pane);

      // Pin the height the pane has now, closed or part-way through closing,
      // before the state changes what CSS applies.
      pane.style.height = `${pane.getBoundingClientRect().height}px`;
      pane.setAttribute(ATTRIBUTE, 'opening');
      pane.setAttribute('aria-hidden', 'false');
      pane.inert = false;
      motion.forceReflow(pane);

      pane.style.height = `${openHeight(pane)}px`;
      settle(pane, generation, signal, () => {
        pane.style.removeProperty('height');
        pane.setAttribute(ATTRIBUTE, 'open');
        onDone?.();
      });
    },

    /**
     * Collapses a pane from the height it has now.
     *
     * @param {HTMLElement} pane
     *   The pane.
     * @param {object} options
     *   Options.
     * @param {AbortSignal} [options.signal]
     *   The widget's signal.
     * @param {HTMLElement} options.trigger
     *   Required. Where focus goes if it is inside the pane; usually the
     *   pane's button (focus.moveFocusOutOfClosingRegion()).
     * @param {Function} [options.onDone]
     *   Runs when the pane is fully closed.
     */
    close(pane, options) {
      const { signal = null, trigger, onDone = null } = options;
      const state = pane.getAttribute(ATTRIBUTE);
      if (state === 'closed' || state === 'closing') {
        return;
      }
      const generation = nextGeneration(pane);

      // An open pane has no inline height; pin the one it has now so the
      // transition has a start value.
      pane.style.height = `${pane.getBoundingClientRect().height}px`;
      motion.forceReflow(pane);

      pane.setAttribute(ATTRIBUTE, 'closing');
      pane.setAttribute('aria-hidden', 'true');
      focus.moveFocusOutOfClosingRegion(pane, trigger);
      pane.inert = true;
      pane.style.height = '0px';
      settle(pane, generation, signal, () => {
        pane.style.removeProperty('height');
        pane.setAttribute(ATTRIBUTE, 'closed');
        onDone?.();
      });
    },
  };

  Drupal.paragraphsBundles.collapse = collapse;
})(Drupal);
