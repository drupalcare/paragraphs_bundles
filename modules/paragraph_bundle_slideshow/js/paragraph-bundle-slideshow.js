/**
 * @file
 * Paragraph Bundle Slideshow.
 *
 * Slideshow with autoplay, navigation dots, arrows, keyboard, and touch support.
 * The lifecycle, reduced motion, arrow keys, rotation and swipe come from the
 * shared libraries (paragraphs_bundles/widget, motion, keyboard, autoplay and
 * swipe); this file keeps what is particular to the slideshow: which slide is
 * shown, the dots, the announcer, the Space shortcut and the focus rule.
 *
 * Filename:     paragraph-bundle-slideshow.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 */
// phpcs:disable Drupal.NamingConventions.UpperCaseConstant
// phpcs:disable Generic.PHP.UpperCaseConstant
// phpcs:disable Squiz.WhiteSpace.OperatorSpacing

((Drupal) => {
  const { attachWidgets, autoplay, keyboard, motion, swipe } =
    Drupal.paragraphsBundles;

  const PARAGRAPHS_BUNDLES = 'paragraphs-bundles';
  const PB_SLIDESHOW = 'pb-slideshow';
  const PB_SLIDESHOW__STAGE = 'pb-slideshow__stage';
  const PB_SLIDESHOW__SLIDES = 'pb-slideshow__slides';
  const PB_SLIDESHOW__SLIDE = 'pb-slideshow__slide';
  const PB_SLIDESHOW__NAV = 'pb-slideshow__nav';
  const PB_SLIDESHOW__NAV_BTN = 'pb-slideshow__nav-btn';
  const PB_SLIDESHOW__ARROWS = 'pb-slideshow__arrows';
  const PB_NAV__ANNOUNCER = 'pb-nav__announcer';
  const PB_NAV__PLAY = 'pb-nav__play';
  const PB_NAV__PREV = 'pb-nav__prev';
  const PB_NAV__NEXT = 'pb-nav__next';
  const PB_IS_ACTIVE = 'pb-is-active';
  const PB_IS_PLAYING = 'pb-is-playing';
  const PB_IS_PAUSED = 'pb-is-paused';
  const PB_U_REDUCED_MOTION = 'pb-u-reduced-motion';

  const PARAGRAPHS_BUNDLES_PB_SLIDESHOW = `.${PARAGRAPHS_BUNDLES}.${PB_SLIDESHOW}`;
  const PARAGRAPHS_BUNDLES_PB_SLIDESHOW_PB_SLIDESHOW__STAGE = `${PARAGRAPHS_BUNDLES_PB_SLIDESHOW} .${PB_SLIDESHOW__STAGE}`;

  const PB_SLIDESHOW__STAGE_OWNED_SLIDES = `:scope > .${PB_SLIDESHOW__SLIDES}`;
  const PB_SLIDESHOW__STAGE_OWNED_SLIDE = `:scope > .${PB_SLIDESHOW__SLIDES} > .${PB_SLIDESHOW__SLIDE}`;
  const PB_SLIDESHOW__STAGE_OWNED_NAV = `:scope > .${PB_SLIDESHOW__NAV}`;
  const PB_SLIDESHOW__STAGE_OWNED_NAV_BTN = `:scope > .${PB_SLIDESHOW__NAV} > .${PB_SLIDESHOW__NAV_BTN}`;
  const PB_SLIDESHOW__STAGE_OWNED_PLAY = `:scope > .${PB_SLIDESHOW__NAV} > .${PB_NAV__PLAY}`;
  const PB_SLIDESHOW__STAGE_OWNED_ARROWS = `:scope > .${PB_SLIDESHOW__ARROWS}`;

  const ONCE_PB_PARAGRAPH_BUNDLE_SLIDESHOW_STAGE =
    'pb-paragraph-bundle-slideshow-stage';

  /**
   * The share of the stage that must be on screen for autoplay to run.
   *
   * ONE answer to "is the slideshow on screen". A scroll handler and an
   * observer used to answer it separately, at 20% and at 50%, so one could
   * restart what the other had just stopped.
   */
  const VISIBLE_RATIO = 0.2;

  /** Elements that consume typed keys themselves. */
  const PB_KEY_OWNING_TEXT_ENTRY =
    'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

  /** Elements that Space activates natively. */
  const PB_KEY_OWNING_CONTROL =
    `${PB_KEY_OWNING_TEXT_ENTRY}, a[href], button, summary, audio, video,` +
    ' [role="button"], [role="tab"], [role="checkbox"], [role="radio"]';

  /**
   * Scrolls the active dot into view within the nav row.
   *
   * @param {HTMLElement} container - Nav container element.
   * @param {HTMLElement} dot - Active nav button.
   */
  const scrollDotIntoView = (container, dot) => {
    const containerRect = container.getBoundingClientRect();
    const dotRect = dot.getBoundingClientRect();
    const dotLeft = dotRect.left - containerRect.left + container.scrollLeft;
    const dotRight = dotLeft + dotRect.width;
    const containerWidth = container.clientWidth;
    const scrollLeft = container.scrollLeft;

    if (dotLeft < scrollLeft) {
      container.scrollTo({
        left: dotLeft - 16,
        behavior: 'smooth',
      });
    } else if (dotRight > scrollLeft + containerWidth) {
      container.scrollTo({
        left: dotRight - containerWidth + 16,
        behavior: 'smooth',
      });
    }
  };

  /**
   * Sets up one slideshow stage.
   *
   * @param {HTMLElement} stage - The `.pb-slideshow__stage` element.
   * @param {AbortSignal} signal - The widget's signal from attachWidgets().
   */
  const setup = (stage, signal) => {
    const slidesContainer = stage.querySelector(
      PB_SLIDESHOW__STAGE_OWNED_SLIDES,
    );
    if (!slidesContainer) {
      return;
    }

    const slides = stage.querySelectorAll(PB_SLIDESHOW__STAGE_OWNED_SLIDE);
    const totalSlides = slides.length;
    if (totalSlides === 0) {
      return;
    }

    const announcer = stage.querySelector(`:scope > .${PB_NAV__ANNOUNCER}`);
    const playPauseButton = stage.querySelector(PB_SLIDESHOW__STAGE_OWNED_PLAY);
    const arrows = stage.querySelector(PB_SLIDESHOW__STAGE_OWNED_ARROWS);
    const nextButton = arrows?.querySelector(`.${PB_NAV__NEXT}`) ?? null;
    const prevButton = arrows?.querySelector(`.${PB_NAV__PREV}`) ?? null;
    const dotsContainer = stage.querySelector(PB_SLIDESHOW__STAGE_OWNED_NAV);
    const dots = stage.querySelectorAll(PB_SLIDESHOW__STAGE_OWNED_NAV_BTN);
    const slideTime = Number.parseInt(stage.dataset.slideTime, 10) || 0;

    // Zero-based index of the slide shown.
    let current = 0;
    // Set by a user action (arrows, dots, keys, swipe) so the next slide
    // change is announced. The timer and the first render stay silent.
    let announceNext = false;
    // Created after the first render, so the first render fires no
    // pb:slidechange (as in the carousel).
    let rotation = null;

    /**
     * Announces the current slide to screen readers after a user action.
     */
    const announceSlide = () => {
      if (announcer && announceNext) {
        announcer.textContent = Drupal.t('Slide @current of @total', {
          '@current': current + 1,
          '@total': totalSlides,
        });
      }
      announceNext = false;
    };

    /**
     * Updates nav dot active state.
     */
    const updateDots = () => {
      dots.forEach((dot, index) => {
        const isActive = index === current;
        dot.classList.toggle(PB_IS_ACTIVE, isActive);
        dot.setAttribute('aria-current', String(isActive));
        if (isActive && dotsContainer) {
          scrollDotIntoView(dotsContainer, dot);
        }
      });
    };

    /**
     * Shows one slide: the only function that changes the slide shown.
     *
     * Visibility itself is CSS: every slide shares one grid cell, so the
     * slides container is always as tall as the tallest slide and the page
     * below never moves; `pb-is-active` decides which slide is visible.
     *
     * `inert` alone takes hidden slides out of the tab order, so authored
     * tabindex values inside a slide are left as the editor set them.
     *
     * @param {number} index - Zero-based index of the slide to show.
     */
    const showSlide = (index) => {
      current = index;
      slides.forEach((slide, slideIndex) => {
        const isActive = slideIndex === current;
        slide.setAttribute('aria-hidden', String(!isActive));
        slide.toggleAttribute('inert', !isActive);
        slide.classList.toggle(PB_IS_ACTIVE, isActive);
      });
      updateDots();
      announceSlide();
      rotation?.slideChanged(current, totalSlides);
    };

    /**
     * Runs a slide change the visitor asked for.
     *
     * The change is announced and the rotation timer starts again from zero,
     * so the new slide gets a full interval.
     *
     * @param {number} index - Zero-based index of the slide to show.
     */
    const userMove = (index) => {
      announceNext = true;
      showSlide(index);
      rotation.restart();
    };

    const nextIndex = () => (current + 1) % totalSlides;
    const prevIndex = () => (current - 1 + totalSlides) % totalSlides;

    /**
     * Keeps focus on the slideshow when a key press hides the focused slide.
     *
     * Focus inside the slide that turns inert would fall to the document
     * body, so it moves to the new active slide instead. Only keyboard moves
     * call this: a timer tick or a button press never moves focus.
     *
     * @param {number} index - Zero-based index of the slide to show.
     */
    const keyboardMove = (index) => {
      const hadFocus = slidesContainer.contains(document.activeElement);
      userMove(index);
      if (!hadFocus) {
        return;
      }
      const slide = slides[current];
      if (!slide.hasAttribute('tabindex')) {
        slide.setAttribute('tabindex', '-1');
        signal.addEventListener(
          'abort',
          () => slide.removeAttribute('tabindex'),
          { once: true },
        );
      }
      slide.focus({ preventScroll: true });
    };

    /**
     * Handles keyboard navigation within the stage.
     *
     * @param {KeyboardEvent} event - Keyboard event.
     */
    const handleKeydown = (event) => {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !stage.contains(active)) {
        return;
      }
      // Text entry owns every printable key and the arrows; never steal
      // them, or a space cannot be typed into a field inside a slide.
      if (active.closest(PB_KEY_OWNING_TEXT_ENTRY)) {
        return;
      }
      const next = keyboard.rovingIndex(event, totalSlides, current, {
        loop: true,
      });
      if (next !== null) {
        event.preventDefault();
        keyboardMove(next);
        return;
      }
      // Space activates a focused control natively (WCAG 2.1.1), so the
      // play/pause shortcut only applies outside one. It works without a
      // button too: a template that renders no play control must still not
      // leave autoplay unstoppable (WCAG 2.2.2).
      if (event.key === ' ' && !active.closest(PB_KEY_OWNING_CONTROL)) {
        event.preventDefault();
        rotation.setPaused(!rotation.isPaused(), event);
      }
    };

    // The class mirrors the visitor's preference, for sites that style it.
    slidesContainer.classList.toggle(
      PB_U_REDUCED_MOTION,
      motion.reducedMotion(),
    );
    motion.onReducedMotionChange(signal, (reduced) => {
      slidesContainer.classList.toggle(PB_U_REDUCED_MOTION, reduced);
    });
    signal.addEventListener(
      'abort',
      () => slidesContainer.classList.remove(PB_U_REDUCED_MOTION),
      { once: true },
    );

    showSlide(0);

    rotation = autoplay.create(stage, signal, {
      interval: slideTime,
      onTick: () => showSlide(nextIndex()),
      button: playPauseButton,
      hoverTarget: slidesContainer,
      focusRoot: stage,
      visibleRatio: VISIBLE_RATIO,
      classes: { playing: PB_IS_PLAYING, paused: PB_IS_PAUSED },
      canRun: () => totalSlides > 1,
    });

    nextButton?.addEventListener('click', () => userMove(nextIndex()), {
      signal,
    });
    prevButton?.addEventListener('click', () => userMove(prevIndex()), {
      signal,
    });
    dots.forEach((dot, index) => {
      dot.addEventListener('click', () => userMove(index), { signal });
    });
    stage.addEventListener('keydown', handleKeydown, { signal });

    // The slideshow only ever slides sideways, so the axis never changes.
    swipe(slidesContainer, signal, {
      axis: 'x',
      onSwipe: (direction) => {
        if (direction === 'left') {
          userMove(nextIndex());
        } else if (direction === 'right') {
          userMove(prevIndex());
        }
      },
    });
  };

  Drupal.behaviors.paragraphSlideshowBundle = attachWidgets({
    onceId: ONCE_PB_PARAGRAPH_BUNDLE_SLIDESHOW_STAGE,
    selector: PARAGRAPHS_BUNDLES_PB_SLIDESHOW_PB_SLIDESHOW__STAGE,
    setup,
  });
})(Drupal);
