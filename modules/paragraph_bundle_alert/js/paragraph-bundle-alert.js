/**
 * @file
 * Paragraph Bundle Alert.
 *
 * Supports: close button, countdown auto-close, date-range auto-hide,
 * and "don't show again today/session" via localStorage/sessionStorage.
 * Built on the Paragraphs Bundles shared base: attachWidgets() owns the
 * lifecycle and focus moves focus out of an alert that closes. A closed alert
 * is inert, which takes everything inside it out of the Tab order.
 *
 * Filename:     paragraph-bundle-alert.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 */
// phpcs:disable Drupal.NamingConventions.UpperCaseConstant
// phpcs:disable Generic.PHP.UpperCaseConstant
// phpcs:disable Squiz.WhiteSpace.OperatorSpacing

((Drupal) => {
  const { attachWidgets, focus } = Drupal.paragraphsBundles;

  const PARAGRAPHS_BUNDLES = 'paragraphs-bundles';
  const PB_ALERT = 'pb-alert';
  const PB_ALERT__CLOSE = 'pb-alert__close';
  const PB_ALERT__PAUSE_ICON = 'pb-alert__pause-icon';
  const PB_ALERT__PLAY_ICON = 'pb-alert__play-icon';
  const PB_IS_CLOSED = 'pb-is-closed';

  const PARAGRAPHS_BUNDLES_PB_ALERT = `.${PARAGRAPHS_BUNDLES}.${PB_ALERT}`;

  const PB_ALERT_OWNED_CLOSE = `:scope > .pb-ui-inner .${PB_ALERT__CLOSE}`;
  const PB_ALERT_OWNED_COUNTDOWN_LABEL = `:scope [data-pb-countdown-label]`;
  const PB_ALERT_OWNED_COUNTDOWN_PAUSE = `:scope [data-pb-countdown-pause]`;

  const STORAGE_KEY_PREFIX = 'pb-alert-closed-';

  // Seconds left when the countdown warns a screen reader user, once.
  const COUNTDOWN_WARNING_SECONDS = 10;

  const ONCE_PB_PARAGRAPH_BUNDLE_ALERT = 'pb-paragraph-bundle-alert';

  /** @type {WeakMap<HTMLElement, number[]>} */
  const alertTimeoutIds = new WeakMap();

  /**
   * @return {string}
   *   Today's UTC date as YYYY-MM-DD, used in the dismissal storage key.
   */
  const getTodayKey = () => {
    const d = new Date();
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  };

  /**
   * @param {HTMLElement} alertBox
   *   The alert container whose dismissal is checked.
   *
   * @return {boolean}
   *   TRUE when the alert was dismissed and its persistence setting keeps it
   *   closed, FALSE otherwise.
   */
  const isClosedByPersist = (alertBox) => {
    const id = alertBox.id || '';
    const persist = alertBox.getAttribute('data-close-persist') || 'none';
    if (persist === 'none') {
      return false;
    }
    if (persist === 'today') {
      const key = `${STORAGE_KEY_PREFIX}${id}-${getTodayKey()}`;
      try {
        return localStorage.getItem(key) === '1';
      } catch {
        return false;
      }
    }
    if (persist === 'session') {
      const key = `${STORAGE_KEY_PREFIX}${id}`;
      try {
        return sessionStorage.getItem(key) === '1';
      } catch {
        return false;
      }
    }
    return false;
  };

  /**
   * @param {HTMLElement} alertBox
   *   The alert container to remember as dismissed.
   */
  const setClosedPersist = (alertBox) => {
    const id = alertBox.id || '';
    const persist = alertBox.getAttribute('data-close-persist') || 'none';
    try {
      if (persist === 'today') {
        const key = `${STORAGE_KEY_PREFIX}${id}-${getTodayKey()}`;
        localStorage.setItem(key, '1');
      } else if (persist === 'session') {
        const key = `${STORAGE_KEY_PREFIX}${id}`;
        sessionStorage.setItem(key, '1');
      }
    } catch {
      // Storage can be unavailable in private contexts; dismissal still works.
    }
  };

  /**
   * @param {HTMLElement} alertBox
   *   The alert container the timer belongs to.
   * @param {number} timeoutId
   *   The id returned by window.setTimeout().
   */
  const trackTimeout = (alertBox, timeoutId) => {
    const existing = alertTimeoutIds.get(alertBox) ?? [];
    existing.push(timeoutId);
    alertTimeoutIds.set(alertBox, existing);
  };

  /**
   * @param {HTMLElement} alertBox
   *   The alert container the timer belongs to.
   * @param {number} delayMs
   *   The delay before the callback runs, in milliseconds.
   * @param {() => void} callback
   *   The function to run when the delay ends.
   */
  const scheduleTimeout = (alertBox, delayMs, callback) => {
    const timeoutId = window.setTimeout(callback, delayMs);
    trackTimeout(alertBox, timeoutId);
  };

  /**
   * @param {HTMLElement} alertBox
   *   The alert container whose timers are cleared.
   */
  const clearAlertTimeouts = (alertBox) => {
    const timeoutIds = alertTimeoutIds.get(alertBox) ?? [];
    timeoutIds.forEach((timeoutId) => {
      window.clearTimeout(timeoutId);
    });
    alertTimeoutIds.delete(alertBox);
  };

  /**
   * @param {HTMLElement} alertBox
   *   The alert container to close.
   * @param {HTMLButtonElement|null} closeButton
   *   The alert's own close button, or null; this function does not read it.
   * @param {boolean} announce
   *   Whether to announce the dismissal to screen readers.
   */
  const closeAlert = (alertBox, closeButton, announce = false) => {
    clearAlertTimeouts(alertBox);

    // WCAG 2.4.3: move focus OUT before the subtree goes inert. If focus is on
    // the close button or the pause button when the alert closes — by click or
    // by countdown — marking the container inert drops focus to <body>, losing
    // the user's place in the document entirely. The control that closed the
    // alert is inside it, so per the WAI-ARIA APG dialog pattern ("the invoking
    // element no longer exists ... focus is set on another element that
    // provides logical work flow",
    // https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) focus goes to the
    // place the alert held: its parent element, which is outside the closing
    // region by definition. (The alert box itself carries the `paragraph`
    // class, so closest('.paragraph') would return the closing region.) When
    // the alert sits directly in <body>, focus goes to the main landmark, the
    // start of the page's content; with no main landmark, to <body> itself,
    // which is still a defined place rather than a lost focus. A tabindex
    // added here is removed when focus leaves, so the anchor does not stay
    // focusable by click.
    if (alertBox.contains(document.activeElement)) {
      const parent = alertBox.parentElement;
      const anchor =
        parent instanceof HTMLElement && parent !== document.body
          ? parent
          : document.querySelector('main, [role="main"]') || document.body;
      if (!anchor.hasAttribute('tabindex')) {
        anchor.setAttribute('tabindex', '-1');
        anchor.addEventListener(
          'blur',
          () => anchor.removeAttribute('tabindex'),
          { once: true },
        );
      }
      focus.moveFocusOutOfClosingRegion(alertBox, anchor);
    }

    alertBox.classList.add(PB_IS_CLOSED);
    alertBox.setAttribute('aria-hidden', 'true');
    alertBox.inert = true;
    // Deliberately no aria-expanded here. Dismissal is one-way: the close
    // button is inside the container being marked inert, so it can never be
    // reached again, and advertising a collapsed disclosure would describe an
    // affordance that does not exist (WCAG 4.1.2). See the matching note in
    // paragraph--alert-bundle.html.twig.
    if (announce) {
      Drupal.announce(Drupal.t('Alert dismissed'), 'polite');
    }
  };

  /**
   * @param {HTMLElement} alertBox
   *   The alert container to set up.
   * @param {AbortSignal} signal
   *   The widget's abort signal; aborting it clears the alert's timers.
   */
  const initAlert = (alertBox, signal) => {
    const closeButton = alertBox.querySelector(PB_ALERT_OWNED_CLOSE);

    // Countdown and date-range timers are not listeners; clear them on unload.
    signal.addEventListener('abort', () => clearAlertTimeouts(alertBox), {
      once: true,
    });

    if (isClosedByPersist(alertBox)) {
      closeAlert(alertBox, closeButton);
      return;
    }

    if (alertBox.classList.contains(PB_IS_CLOSED)) {
      alertBox.setAttribute('aria-hidden', 'true');
      alertBox.inert = true;
    } else {
      alertBox.removeAttribute('aria-hidden');
      alertBox.inert = false;
    }

    const dismissalType =
      alertBox.getAttribute('data-dismissal-type') || 'none';

    if (dismissalType === 'date_range') {
      const endTs =
        parseInt(alertBox.getAttribute('data-date-range-end'), 10) || 0;
      if (endTs > 0) {
        const checkEnd = () => {
          if (signal.aborted) {
            return;
          }
          const nowSec = Math.floor(Date.now() / 1000);
          if (nowSec >= endTs) {
            closeAlert(alertBox, closeButton);
            return;
          }
          const delaySec = Math.min(endTs - nowSec, 30);
          scheduleTimeout(alertBox, delaySec * 1000, checkEnd);
        };
        checkEnd();
      }
    }

    let countdownSeconds =
      parseInt(alertBox.getAttribute('data-countdown-seconds'), 10) || 0;
    const countdownLabelEl = alertBox.querySelector(
      PB_ALERT_OWNED_COUNTDOWN_LABEL,
    );
    if (
      dismissalType === 'countdown' &&
      countdownSeconds <= 0 &&
      countdownLabelEl
    ) {
      const fromLabel = parseInt(countdownLabelEl.textContent ?? '', 10);
      if (!Number.isNaN(fromLabel) && fromLabel > 0) {
        countdownSeconds = fromLabel;
      }
    }

    if (dismissalType === 'countdown' && countdownSeconds > 0) {
      let remaining = countdownSeconds;
      if (countdownLabelEl) {
        countdownLabelEl.textContent = String(remaining);
      }

      // WCAG 2.2.1 Timing Adjustable: the countdown removes content on a time
      // limit, so the user must be able to turn that limit off. Two ways in,
      // tracked separately so they cannot fight each other:
      //   - `manuallyPaused` — the explicit control, and it wins. Once a user
      //     presses pause, moving the mouse away must NOT silently restart the
      //     timer that is about to delete what they are reading.
      //   - `hoverPaused` — pointer or keyboard focus inside the alert. Reading
      //     or tabbing through it is itself evidence the user needs more time.
      const pauseButton = alertBox.querySelector(
        PB_ALERT_OWNED_COUNTDOWN_PAUSE,
      );
      let manuallyPaused = false;
      let hoverPaused = false;
      const isPaused = () => manuallyPaused || hoverPaused;

      const tick = () => {
        if (signal.aborted) {
          return;
        }
        // Paused: keep the loop alive but do not consume a second, so resuming
        // continues from where it stopped rather than restarting.
        if (isPaused()) {
          scheduleTimeout(alertBox, 1000, tick);
          return;
        }
        remaining -= 1;
        if (countdownLabelEl) {
          countdownLabelEl.textContent = String(remaining > 0 ? remaining : 0);
        }
        // The digits are hidden from assistive technology (they change every
        // second), so a screen reader user gets ONE warning before the alert
        // goes, and only when the countdown was long enough to need it.
        if (
          remaining === COUNTDOWN_WARNING_SECONDS &&
          countdownSeconds > COUNTDOWN_WARNING_SECONDS
        ) {
          Drupal.announce(
            Drupal.t('This alert closes in @count seconds.', {
              '@count': remaining,
            }),
            'polite',
          );
        }
        if (remaining <= 0) {
          closeAlert(alertBox, closeButton);
          return;
        }
        scheduleTimeout(alertBox, 1000, tick);
      };

      if (pauseButton) {
        // A fixed label plus aria-pressed: "Pause ..., pressed" means paused.
        // Changing the label as well would say the state twice and read as
        // "Resume ..., pressed".
        const syncPauseButton = () => {
          pauseButton.setAttribute(
            'aria-pressed',
            manuallyPaused ? 'true' : 'false',
          );
          const pauseIcon = pauseButton.querySelector(
            `.${PB_ALERT__PAUSE_ICON}`,
          );
          const playIcon = pauseButton.querySelector(`.${PB_ALERT__PLAY_ICON}`);
          if (pauseIcon) {
            pauseIcon.hidden = manuallyPaused;
          }
          if (playIcon) {
            playIcon.hidden = !manuallyPaused;
          }
        };

        pauseButton.addEventListener(
          'click',
          () => {
            manuallyPaused = !manuallyPaused;
            syncPauseButton();
            Drupal.announce(
              manuallyPaused
                ? Drupal.t('Countdown paused')
                : Drupal.t('Countdown resumed'),
              'polite',
            );
          },
          { signal },
        );
      }

      alertBox.addEventListener(
        'mouseenter',
        () => {
          hoverPaused = true;
        },
        { signal },
      );
      alertBox.addEventListener(
        'mouseleave',
        () => {
          hoverPaused = false;
        },
        { signal },
      );
      alertBox.addEventListener(
        'focusin',
        () => {
          hoverPaused = true;
        },
        { signal },
      );
      alertBox.addEventListener(
        'focusout',
        (event) => {
          // relatedTarget is where focus is going; null means it left the document.
          if (!alertBox.contains(event.relatedTarget)) {
            hoverPaused = false;
          }
        },
        { signal },
      );

      scheduleTimeout(alertBox, 1000, tick);
    }

    if (closeButton) {
      // One-way dismiss — see closeAlert(). The former re-open branch was dead
      // code: it could only be reached by clicking a button that closeAlert()
      // had already made inert.
      closeButton.addEventListener(
        'click',
        () => {
          setClosedPersist(alertBox);
          closeAlert(alertBox, closeButton, true);
        },
        { signal },
      );
    }
  };

  /**
   * Drupal behavior for the alert bundle.
   *
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.paragraphBundleAlert = attachWidgets({
    onceId: ONCE_PB_PARAGRAPH_BUNDLE_ALERT,
    selector: PARAGRAPHS_BUNDLES_PB_ALERT,
    setup: initAlert,
  });
})(Drupal);
