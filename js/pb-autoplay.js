/**
 * @file
 * Paragraphs Bundles: one autoplay controller for every rotating widget.
 *
 * A carousel, 3D carousel or slideshow hands its rotation to autoplay.create()
 * instead of keeping its own timer and its own set of holds. Rotation runs
 * only while ALL of these are true:
 * - the visitor has not paused it (the Play/Pause button, or reduced motion:
 *   with prefers-reduced-motion on, it starts paused, and turning reduced
 *   motion on mid-visit pauses it; turning it off never resumes by itself);
 * - the pointer is not over `hoverTarget`;
 * - keyboard focus is not inside `focusRoot`, unless the visitor pressed Play
 *   while focused there (a trusted press lifts the focus hold until focus
 *   leaves; a script calling button.click() toggles pause but never lifts it);
 * - at least `visibleRatio` of the root is on screen (IntersectionObserver);
 * - the tab is visible (visibilitychange);
 * - the root is still in the document (no timer is ever started for a
 *   detached root);
 * - `canRun()` returns TRUE.
 *
 * Events, dispatched on the root as bubbling CustomEvents:
 * - `pb:slidechange`, detail `{index, total}`: the widget calls
 *   controller.slideChanged(index, total) from the one function that shows a
 *   slide, so the event fires for timer ticks and user moves alike, and also
 *   when rotation is off (interval 0). Patterns
 *   listen to it instead of watching the markup with a MutationObserver.
 * - `pb:timerrestart`, detail `{interval}`: fired each time a rotation timer
 *   starts, so a pattern's progress ring can restart in step instead of
 *   restarting the timer with two play.click() calls.
 *
 * Everything is torn down when `signal` aborts (the widget's signal from
 * attachWidgets()): listeners, the observer and the timer.
 *
 * This file owns rotation for every bundle and pattern: no widget keeps a
 * rotation timer or a hold list of its own.
 *
 * Browser APIs: IntersectionObserver
 * (https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver),
 * visibilitychange
 * (https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event),
 * Event.isTrusted
 * (https://developer.mozilla.org/en-US/docs/Web/API/Event/isTrusted),
 * CustomEvent
 * (https://developer.mozilla.org/en-US/docs/Web/API/CustomEvent/CustomEvent).
 *
 * Filename:     pb-autoplay.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  Drupal.paragraphsBundles = Drupal.paragraphsBundles || {};

  /**
   * The button's state classes when the widget passes none.
   */
  const DEFAULT_CLASSES = { playing: 'pb-is-playing', paused: 'pb-is-paused' };

  /**
   * The share of the root that must be on screen when the widget passes none.
   */
  const DEFAULT_VISIBLE_RATIO = 0.3;

  /**
   * Fires pb:slidechange on the widget root.
   *
   * @param {HTMLElement} root
   *   The widget root.
   * @param {number} index
   *   The slide (or page) now shown.
   * @param {number} total
   *   The number of slides (or pages).
   */
  const dispatchSlideChange = (root, index, total) => {
    root.dispatchEvent(
      new CustomEvent('pb:slidechange', {
        bubbles: true,
        detail: { index, total },
      }),
    );
  };

  /**
   * The controller of a widget whose rotation is off (interval 0).
   *
   * Nothing rotates and nothing is bound, but slideChanged() still fires
   * pb:slidechange: a visitor moving by arrows, dots, keys or swipe changes the
   * slide whether autoplay is on or not, and patterns listen for that event.
   *
   * @param {HTMLElement} root
   *   The widget root, the target of pb:slidechange.
   *
   * @return {Object}
   *   A controller that reports paused and whose only working method is
   *   slideChanged().
   */
  const inert = (root) => ({
    start() {},
    stop() {},
    restart() {},
    isPaused: () => true,
    setPaused() {},
    slideChanged(index, total) {
      dispatchSlideChange(root, index, total);
    },
  });

  const autoplay = {
    /**
     * Creates the autoplay controller of one widget.
     *
     * @param {HTMLElement} root
     *   The widget root: observed for visibility and the target of the
     *   pb:slidechange and pb:timerrestart events.
     * @param {AbortSignal} signal
     *   The widget's signal; aborting it tears everything down.
     * @param {Object} options
     *   The options.
     * @param {number} options.interval
     *   Milliseconds between ticks. 0 or less (or not a number) turns rotation
     *   off: nothing is bound and the controller does nothing except
     *   slideChanged(), which still fires pb:slidechange. Range checks and
     *   defaults stay with the bundle, which owns its configuration.
     * @param {Function} options.onTick
     *   Called on every tick; advances the widget by one step.
     * @param {HTMLElement|null} [options.button]
     *   The Play/Pause button. Its aria-label is `labels.play` while paused
     *   and `labels.pause` while playing; it never carries aria-pressed,
     *   because a changing label plus a pressed state reads as "Play,
     *   pressed". Its direct children `.pb-nav__play-icon` and
     *   `.pb-nav__pause-icon` are shown and hidden to match.
     * @param {{play: string, pause: string}} [options.labels]
     *   The button's labels, already translated by the widget (for example
     *   Drupal.t('Play carousel')). Default Drupal.t('Play slideshow') and
     *   Drupal.t('Pause slideshow').
     * @param {HTMLElement} [options.hoverTarget]
     *   The element whose hover holds rotation. Defaults to root.
     * @param {HTMLElement} [options.focusRoot]
     *   The element whose keyboard focus holds rotation. Defaults to root.
     * @param {number} [options.visibleRatio]
     *   The share of the root (0 to 1) that must be on screen. Default 0.3.
     * @param {{playing: string, paused: string}} [options.classes]
     *   The button classes for each state. Default pb-is-playing and
     *   pb-is-paused.
     * @param {Function} [options.canRun]
     *   Extra condition checked before each start, for example "more than one
     *   slide". Default: always TRUE.
     *
     * @return {Object}
     *   The controller:
     *   - start(): starts the timer if every condition allows it.
     *   - stop(): clears the timer; holds and the paused state are unchanged.
     *   - restart(): starts the timer again from zero, for example after a
     *     user move, so the next slide gets a full interval.
     *   - isPaused(): TRUE when the visitor paused (or reduced motion did).
     *   - setPaused(paused, event): pauses or plays. Pass the triggering event:
     *     only a trusted event lifts the focus hold when playing.
     *   - slideChanged(index, total): fires pb:slidechange, also when
     *     rotation is off.
     */
    create(root, signal, options) {
      const interval = Number(options.interval);
      if (!(interval > 0) || signal.aborted) {
        return inert(root);
      }

      const { motion } = Drupal.paragraphsBundles;
      const button = options.button || null;
      const hoverTarget = options.hoverTarget || root;
      const focusRoot = options.focusRoot || root;
      const visibleRatio =
        typeof options.visibleRatio === 'number'
          ? options.visibleRatio
          : DEFAULT_VISIBLE_RATIO;
      const classes = { ...DEFAULT_CLASSES, ...options.classes };
      const canRun = options.canRun || (() => true);
      const labels = {
        play: options.labels?.play || Drupal.t('Play slideshow'),
        pause: options.labels?.pause || Drupal.t('Pause slideshow'),
      };

      let paused = motion.reducedMotion();
      let hoverHold = false;
      let focusHold = false;
      // Set by a trusted Play press while focus is inside focusRoot; cleared
      // when focus leaves or the visitor pauses.
      let playRequested = false;
      // FALSE until the observer's first report, so nothing rotates off screen.
      let visible = false;
      let timer = null;

      const stop = () => {
        if (timer !== null) {
          clearInterval(timer);
          timer = null;
        }
      };

      const start = () => {
        stop();
        if (
          signal.aborted ||
          !root.isConnected ||
          paused ||
          hoverHold ||
          (focusHold && !playRequested) ||
          !visible ||
          document.hidden ||
          !canRun()
        ) {
          return;
        }
        timer = setInterval(() => {
          // A third party removed the root without a detach: stop for good.
          if (!root.isConnected) {
            stop();
            return;
          }
          options.onTick();
        }, interval);
        root.dispatchEvent(
          new CustomEvent('pb:timerrestart', {
            bubbles: true,
            detail: { interval },
          }),
        );
      };

      const updateButton = () => {
        if (!button) {
          return;
        }
        button.classList.toggle(classes.playing, !paused);
        button.classList.toggle(classes.paused, paused);
        button.removeAttribute('aria-pressed');
        button.setAttribute('aria-label', paused ? labels.play : labels.pause);
        button
          .querySelector(':scope > .pb-nav__play-icon')
          ?.toggleAttribute('hidden', !paused);
        button
          .querySelector(':scope > .pb-nav__pause-icon')
          ?.toggleAttribute('hidden', paused);
      };

      const setPaused = (next, event) => {
        paused = Boolean(next);
        playRequested = !paused && Boolean(event?.isTrusted);
        updateButton();
        if (paused) {
          stop();
        } else {
          start();
        }
      };

      button?.addEventListener('click', (event) => setPaused(!paused, event), {
        signal,
      });

      hoverTarget.addEventListener(
        'mouseenter',
        () => {
          hoverHold = true;
          stop();
        },
        { signal },
      );
      hoverTarget.addEventListener(
        'mouseleave',
        () => {
          hoverHold = false;
          start();
        },
        { signal },
      );

      focusRoot.addEventListener(
        'focusin',
        () => {
          // Focus arriving from outside starts a fresh hold.
          if (!focusHold) {
            playRequested = false;
          }
          focusHold = true;
          if (!playRequested) {
            stop();
          }
        },
        { signal },
      );
      focusRoot.addEventListener(
        'focusout',
        (event) => {
          if (event.relatedTarget && focusRoot.contains(event.relatedTarget)) {
            return;
          }
          focusHold = false;
          playRequested = false;
          start();
        },
        { signal },
      );

      document.addEventListener(
        'visibilitychange',
        () => {
          if (document.hidden) {
            stop();
          } else {
            start();
          }
        },
        { signal },
      );

      motion.onReducedMotionChange(signal, (reduced) => {
        if (reduced) {
          setPaused(true);
        }
      });

      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          visible =
            entry.isIntersecting && entry.intersectionRatio >= visibleRatio;
          if (visible) {
            start();
          } else {
            stop();
          }
        },
        { threshold: [0, visibleRatio, 1] },
      );
      observer.observe(root);

      signal.addEventListener(
        'abort',
        () => {
          stop();
          observer.disconnect();
        },
        { once: true },
      );

      updateButton();

      return {
        start,
        stop,
        restart: start,
        isPaused: () => paused,
        setPaused,
        slideChanged(index, total) {
          dispatchSlideChange(root, index, total);
        },
      };
    },
  };

  Drupal.paragraphsBundles.autoplay = autoplay;
})(Drupal);
