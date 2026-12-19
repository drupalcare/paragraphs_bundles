/**
 * @file
 * Pattern Fuse for the Alert: passes the countdown to the burning line.
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  const SELECTOR = '.pb-pattern--alert-fuse[data-dismissal-type="countdown"]';
  const ONCE_ID = 'pb-pattern-alert-fuse';
  const RUNNING = 'pb-pattern-fuse--running';
  const PAUSED = 'pb-pattern-fuse--paused';
  const SECONDS_VAR = '--pb-pattern-fuse-seconds';
  const PAUSE_BUTTON =
    ':scope > .pb-ui-inner > .pb-alert--top > .pb-alert__countdown > [data-pb-countdown-pause]';

  /**
   * Starts the line for one alert.
   *
   * @param {HTMLElement} root
   *   The paragraph carrying the Pattern class.
   * @param {AbortSignal} signal
   *   Stops watching when aborted.
   */
  const setup = (root, signal) => {
    const seconds = parseInt(root.dataset.countdownSeconds, 10);
    if (!(seconds > 0) || root.classList.contains('pb-is-closed')) {
      return;
    }
    root.style.setProperty(SECONDS_VAR, `${seconds}s`);
    root.classList.add(RUNNING);

    const pause = root.querySelector(PAUSE_BUTTON);
    let observer = null;
    if (pause) {
      observer = new MutationObserver(() => {
        root.classList.toggle(
          PAUSED,
          pause.getAttribute('aria-pressed') === 'true',
        );
      });
      observer.observe(pause, {
        attributes: true,
        attributeFilter: ['aria-pressed'],
      });
    }

    signal.addEventListener(
      'abort',
      () => {
        if (observer) {
          observer.disconnect();
        }
        root.classList.remove(RUNNING, PAUSED);
        root.style.removeProperty(SECONDS_VAR);
      },
      { once: true },
    );
  };

  Drupal.behaviors.pbPatternAlertFuse = attachWidgets({
    onceId: ONCE_ID,
    selector: SELECTOR,
    setup,
  });
})(Drupal);
