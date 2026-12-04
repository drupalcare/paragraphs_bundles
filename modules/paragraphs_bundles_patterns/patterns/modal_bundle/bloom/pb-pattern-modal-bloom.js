/**
 * @file
 * Pattern Bloom for the Modal: tells CSS where the opening button is.
 *
 * Reads the button's center and writes it to two variables on the dialog. PB's
 * script still owns opening, closing, the focus trap, Escape and inert. The
 * listener runs in the capture phase so the position is written before PB's
 * click handler opens the dialog. A keyboard click has the same position.
 */

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;
  const OPENER = ':scope > .pb-modal__button > .pb-ui-btn';
  const DIALOG = ':scope > .pb-modal__dialog';
  const VAR_X = '--pb-pattern-bloom-x';
  const VAR_Y = '--pb-pattern-bloom-y';

  /**
   * Keeps a coordinate on the screen, for a button scrolled out of view.
   *
   * @param {number} value
   *   The coordinate.
   * @param {number} max
   *   The viewport size on that axis.
   *
   * @return {number}
   *   The coordinate between 0 and max.
   */
  const onScreen = (value, max) => Math.min(Math.max(value, 0), max);

  /**
   * Sets up one Bloom modal.
   *
   * @param {HTMLElement} root
   *   The paragraph carrying the Pattern class.
   * @param {AbortSignal} signal
   *   Stops listening and clears the two variables when aborted.
   */
  const setup = (root, signal) => {
    const opener = root.querySelector(OPENER);
    const dialog = root.querySelector(DIALOG);
    if (!opener || !dialog) {
      return;
    }
    root.addEventListener(
      'click',
      (event) => {
        if (!opener.contains(event.target)) {
          return;
        }
        const box = opener.getBoundingClientRect();
        const x = onScreen(box.left + box.width / 2, window.innerWidth);
        const y = onScreen(box.top + box.height / 2, window.innerHeight);
        dialog.style.setProperty(VAR_X, `${x}px`);
        dialog.style.setProperty(VAR_Y, `${y}px`);
      },
      { capture: true, signal },
    );
    signal.addEventListener(
      'abort',
      () => {
        dialog.style.removeProperty(VAR_X);
        dialog.style.removeProperty(VAR_Y);
      },
      { once: true },
    );
  };

  Drupal.behaviors.pbPatternModalBloom = attachWidgets({
    onceId: 'pb-pattern-modal-bloom',
    selector: '.pb-pattern--modal-bloom',
    setup,
  });
})(Drupal);
