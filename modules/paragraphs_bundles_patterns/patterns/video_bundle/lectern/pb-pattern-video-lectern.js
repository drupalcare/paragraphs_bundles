/**
 * @file
 * Pattern Lectern: opens the transcript on a wide region.
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  const ONCE_ID = 'pb-pattern-video-lectern';
  const ROOT = '.pb-pattern--video-lectern';
  const WIDE_REM = 44;

  /**
   * @param {HTMLElement} root
   *   The paragraph.
   * @return {boolean}
   *   Whether the transcript has its own column.
   */
  const isWide = (root) => {
    const rem = parseFloat(
      window.getComputedStyle(document.documentElement).fontSize,
    );
    return root.offsetWidth >= WIDE_REM * rem;
  };

  /**
   * @param {HTMLElement} root
   *   The paragraph.
   * @param {AbortSignal} signal
   *   The widget's signal from attachWidgets().
   */
  const setup = (root, signal) => {
    const details = root.querySelector(
      ':scope > .pb-video__inner > .pb-video__transcript',
    );
    const panel = details?.querySelector(':scope > :not(summary)');
    if (!details || !panel) {
      return;
    }

    const summary = details.querySelector(':scope > summary');
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', summary ? summary.textContent.trim() : '');

    let decided = false;
    const update = () => {
      if (!decided && root.offsetWidth > 0) {
        decided = true;
        details.open = isWide(root);
      }
      if (panel.scrollHeight > panel.clientHeight) {
        panel.tabIndex = 0;
      } else {
        panel.removeAttribute('tabindex');
      }
    };

    details.addEventListener('toggle', update, { signal });
    const observer = new ResizeObserver(update);
    observer.observe(root);
    observer.observe(panel);

    signal.addEventListener(
      'abort',
      () => {
        observer.disconnect();
        panel.removeAttribute('tabindex');
        panel.removeAttribute('role');
        panel.removeAttribute('aria-label');
      },
      { once: true },
    );
  };

  Drupal.behaviors.pbPatternVideoLectern = attachWidgets({
    onceId: ONCE_ID,
    selector: ROOT,
    setup,
  });
})(Drupal);
