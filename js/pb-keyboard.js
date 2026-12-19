/**
 * @file
 * Paragraphs Bundles: roving keyboard navigation (Arrow keys, Home, End).
 *
 * rovingIndex() only works out WHICH item a key press moves to. The caller
 * moves focus or activates the item, and calls preventDefault() only when the
 * result is not NULL, so keys the widget does not use keep their browser
 * behavior.
 *
 * This file owns the Arrow, Home and End key mapping: no bundle or pattern
 * keeps a key switch of its own for moving between items.
 *
 * Browser APIs: KeyboardEvent.key
 * (https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/key).
 *
 * Filename:     pb-keyboard.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  Drupal.paragraphsBundles = Drupal.paragraphsBundles || {};

  /**
   * Whether an element is laid out right to left.
   *
   * @param {EventTarget|null} target
   *   The element that received the key press.
   *
   * @return {boolean}
   *   TRUE when its computed direction is rtl.
   */
  const isRtl = (target) =>
    target instanceof Element &&
    window.getComputedStyle(target).direction === 'rtl';

  Drupal.paragraphsBundles.keyboard = {
    /**
     * The index a key press moves to in a list of items, or NULL.
     *
     * @param {KeyboardEvent} event
     *   The keydown event.
     * @param {number} count
     *   How many items the list has.
     * @param {number} current
     *   The index of the current item.
     * @param {object} [options]
     *   Options.
     * @param {string} [options.orientation='horizontal']
     *   `horizontal` (Left/Right, mirrored in right-to-left text), `vertical`
     *   (Up/Down) or `both`.
     * @param {boolean} [options.loop=true]
     *   Wrap from the last item to the first and back; otherwise stop at the
     *   ends.
     *
     * @return {number|null}
     *   The new index; NULL when the key is not a navigation key here, a
     *   modifier is held, or the list is empty.
     */
    rovingIndex(event, count, current, options = {}) {
      const { orientation = 'horizontal', loop = true } = options;
      if (count < 1 || event.altKey || event.ctrlKey || event.metaKey) {
        return null;
      }

      const horizontal = orientation !== 'vertical';
      const vertical = orientation !== 'horizontal';
      const rtl = horizontal && isRtl(event.currentTarget || event.target);
      let step = 0;

      switch (event.key) {
        case 'Home':
          return 0;

        case 'End':
          return count - 1;

        case 'ArrowRight':
          if (horizontal) {
            step = rtl ? -1 : 1;
          }
          break;

        case 'ArrowLeft':
          if (horizontal) {
            step = rtl ? 1 : -1;
          }
          break;

        case 'ArrowDown':
          step = vertical ? 1 : 0;
          break;

        case 'ArrowUp':
          step = vertical ? -1 : 0;
          break;

        default:
          return null;
      }

      if (step === 0) {
        return null;
      }
      const next = current + step;
      if (loop) {
        return (next + count) % count;
      }
      return Math.min(Math.max(next, 0), count - 1);
    },
  };
})(Drupal);
