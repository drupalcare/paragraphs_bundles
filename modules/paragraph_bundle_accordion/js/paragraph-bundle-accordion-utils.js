/**
 * @file
 * Lightweight slide helpers for smooth animations without jQuery.
 *
 * Provides reusable slideUp and slideDown utilities for accordion animations.
 *
 * Filename:     paragraph-bundle-accordion-utils.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 */
// phpcs:disable Drupal.NamingConventions.UpperCaseConstant
// phpcs:disable Generic.PHP.UpperCaseConstant
// phpcs:disable Squiz.WhiteSpace.OperatorSpacing

((Drupal) => {
  /**
   * Initialize the accordion namespace if it doesn't exist.
   *
   * @namespace Drupal.paragraphBundleAccordion
   */
  Drupal.paragraphBundleAccordion = Drupal.paragraphBundleAccordion || {};

  /**
   * Reads a layout property so the browser flushes pending style changes.
   *
   * The read is the whole point and the value is discarded: without it the
   * browser coalesces the height just written with the one written next and
   * the transition never runs. Written as a call rather than a bare
   * `target.offsetHeight;` statement because that reads as dead code to both
   * ESLint and the next person.
   *
   * @param {HTMLElement} target - The element to measure.
   *
   * @return {number} The measured height, unused by callers.
   */
  const forceReflow = (target) => target.offsetHeight;

  /**
   * The timer of a slide still running on each element.
   *
   * A slide that starts cancels the one before it on the same pane, so opening
   * a pane that is still closing never has the old close hide it a moment
   * later.
   *
   * @type {WeakMap<HTMLElement, number>}
   */
  const pendingSlides = new WeakMap();

  /**
   * Cancels the slide still running on an element, if any.
   *
   * @param {HTMLElement} target - The element.
   */
  const cancelPending = (target) => {
    clearTimeout(pendingSlides.get(target));
    pendingSlides.delete(target);
  };

  /**
   * The inline properties a slide writes, as CSS property names.
   *
   * CSSStyleDeclaration.removeProperty() takes the CSS name (`padding-top`),
   * not the camelCase script name (`paddingTop`), which it silently ignores.
   * Clearing with camelCase names left these values on the pane after every
   * slide.
   *
   * @type {string[]}
   */
  const SLIDE_PROPERTIES = [
    'height',
    'padding-top',
    'padding-bottom',
    'margin-top',
    'margin-bottom',
    'overflow',
    'box-sizing',
    'transition-property',
    'transition-duration',
    'transition-timing-function',
  ];

  /**
   * The box properties a slide animates along with the height.
   *
   * @type {string[]}
   */
  const BOX_PROPERTIES = [
    'padding-top',
    'padding-bottom',
    'margin-top',
    'margin-bottom',
  ];

  /**
   * Removes every inline style a slide wrote, leaving `display` alone.
   *
   * @param {HTMLElement} target - The element to clean up.
   */
  const removeStyles = (target) => {
    SLIDE_PROPERTIES.forEach((property) => {
      target.style.removeProperty(property);
    });
  };

  /**
   * Sets the transition a slide runs with.
   *
   * @param {HTMLElement} target - The element.
   * @param {number} duration - Duration in milliseconds.
   */
  const setTransition = (target, duration) => {
    target.style.transitionProperty = 'height, margin, padding';
    target.style.transitionDuration = `${duration}ms`;
    target.style.transitionTimingFunction = 'ease-in-out';
  };

  /**
   * Animates an element to collapse (slide up) and hides it.
   *
   * Call it while the element is still shown: it animates from the height
   * the element has now, which is also right when an opening slide is still
   * running. Anything that hides the element through CSS (the inactive state
   * class) belongs in `onDone`, which runs as the element is hidden.
   *
   * @param {HTMLElement} target - The element to collapse.
   * @param {number} [duration=300] - Animation duration in milliseconds.
   * @param {Function} [onDone] - Runs when the collapse ends.
   */
  const slideUp = (target, duration = 300, onDone = null) => {
    if (!target) {
      return;
    }
    cancelPending(target);

    target.style.boxSizing = 'border-box';
    target.style.height = `${target.offsetHeight}px`;
    target.style.overflow = 'hidden';
    forceReflow(target);

    setTransition(target, duration);
    target.setAttribute('aria-hidden', 'true');
    target.style.height = '0';
    BOX_PROPERTIES.forEach((property) => {
      target.style.setProperty(property, '0');
    });

    pendingSlides.set(
      target,
      setTimeout(() => {
        pendingSlides.delete(target);
        if (onDone) {
          onDone();
        }
        target.style.display = 'none';
        removeStyles(target);
      }, duration),
    );
  };

  /**
   * Animates an element to expand (slide down) and shows it.
   *
   * Starts from zero, or, when it is opened again before a closing slide
   * ends, from wherever that slide had got to. The open height is measured
   * with every slide style cleared, so a slide that was cut short cannot
   * shrink the target.
   *
   * @param {HTMLElement} target - The element to expand.
   * @param {string} [display='block'] - The display value to use when showing.
   * @param {number} [duration=300] - Animation duration in milliseconds.
   */
  const slideDown = (target, display = 'block', duration = 300) => {
    if (!target) {
      return;
    }
    const wasSliding = pendingSlides.has(target);
    cancelPending(target);

    // Where to start. A slide that was cut short starts from where the
    // element is now; otherwise from zero, as on a first open.
    const computed = window.getComputedStyle(target);
    const resume = wasSliding && computed.display !== 'none';
    const start = { height: resume ? `${target.offsetHeight}px` : '0' };
    BOX_PROPERTIES.forEach((property) => {
      start[property] = resume ? computed.getPropertyValue(property) : '0';
    });

    // The open height, with nothing left over from an earlier slide.
    removeStyles(target);
    target.style.removeProperty('display');
    let computedDisplay = window.getComputedStyle(target).display;
    if (computedDisplay === 'none') {
      computedDisplay = display;
    }
    target.style.display = computedDisplay;
    target.style.boxSizing = 'border-box';
    const height = target.offsetHeight;

    // Back to the start point, then animate to the open height.
    target.style.overflow = 'hidden';
    target.style.height = start.height;
    BOX_PROPERTIES.forEach((property) => {
      target.style.setProperty(property, start[property]);
    });
    forceReflow(target);

    setTransition(target, duration);
    target.setAttribute('aria-hidden', 'false');
    target.style.height = `${height}px`;
    BOX_PROPERTIES.forEach((property) => {
      target.style.removeProperty(property);
    });

    pendingSlides.set(
      target,
      setTimeout(() => {
        pendingSlides.delete(target);
        removeStyles(target);
      }, duration),
    );
  };

  // Export utilities to Drupal namespace
  Drupal.paragraphBundleAccordion.slideUp = slideUp;
  Drupal.paragraphBundleAccordion.slideDown = slideDown;
})(Drupal);
