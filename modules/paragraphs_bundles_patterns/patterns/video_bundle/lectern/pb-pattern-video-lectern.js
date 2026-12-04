/**
 * @file
 * Pattern Lectern: opens the transcript on a wide region.
 *
 * A phone keeps it closed. The transcript text scrolls inside its panel, so a
 * panel that actually scrolls is made focusable for the keyboard. Without this
 * script the transcript still opens and closes as a normal disclosure. The
 * lifecycle comes from the shared base (paragraphs_bundles/widget).
 */

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  const ONCE_ID = 'pb-pattern-video-lectern';
  const ROOT = '.pb-pattern--video-lectern';
  // The same width as the @container rule in the CSS, in the same unit.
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

    // A paragraph inside a closed tab has no width yet. The choice waits for
    // one, then is made once: after that the transcript is the visitor's.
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
