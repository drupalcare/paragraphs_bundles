/**
 * @file
 * Paragraph Bundle Carousel.
 *
 * Carousel with horizontal, vertical, and hybrid layouts, touch, keyboard,
 * dots, and autoplay. The widget lifecycle, rotation, roving keys and swipe
 * come from the shared libraries (paragraphs_bundles/widget, /autoplay,
 * /keyboard, /swipe); this file keeps the carousel's own layout and paging.
 *
 * Every page change fires `pb:slidechange` {index, total} (page index and
 * page count) on the viewport through the autoplay controller, and each
 * rotation timer start fires `pb:timerrestart`, so Patterns can follow the
 * carousel without watching its markup.
 *
 * Filename:     paragraph-bundle-carousel.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 */
// phpcs:disable Drupal.NamingConventions.UpperCaseConstant
// phpcs:disable Generic.PHP.UpperCaseConstant
// phpcs:disable Squiz.WhiteSpace.OperatorSpacing

((Drupal) => {
  const { attachWidgets, autoplay, debounce, keyboard, swipe } =
    Drupal.paragraphsBundles;

  const PARAGRAPHS_BUNDLES = 'paragraphs-bundles';
  const PB_CAROUSEL = 'pb-carousel';
  const PB_CAROUSEL__VIEWPORT = 'pb-carousel__viewport';
  const PB_CAROUSEL__WRAPPER = 'pb-carousel__wrapper';
  const PB_CAROUSEL__SLIDES = 'pb-carousel__slides';
  const PB_CAROUSEL__SLIDE = 'pb-carousel__slide';
  const PB_CAROUSEL__DOTS = 'pb-carousel__dots';
  const PB_CAROUSEL__DOT = 'pb-carousel__dot';
  const PB_CAROUSEL__OPTIONS_BAR = 'pb-carousel__options-bar';
  const PB_CAROUSEL__ANNOUNCER = 'pb-carousel__announcer';
  const PB_NAV__PREV = 'pb-nav__prev';
  const PB_NAV__NEXT = 'pb-nav__next';
  const PB_CAROUSEL__BOTTOM_BAR = 'pb-carousel__bottom-bar';
  const PB_CAROUSEL__PLAY_PAUSE = 'pb-carousel__play-pause';
  const PB_IS_ACTIVE = 'pb-is-active';
  const PB_IS_INACTIVE = 'pb-is-inactive';
  const PB_IS_CURRENT = 'pb-is-current';
  const PB_IS_VISIBLE = 'pb-is-visible';
  const PB_U_SMALL_SCREEN = 'pb-u-small-screen';
  const PB_U_LARGE_SCREEN = 'pb-u-large-screen';

  const PARAGRAPHS_BUNDLES_PB_CAROUSEL = `.${PARAGRAPHS_BUNDLES}.${PB_CAROUSEL}`;
  const PARAGRAPHS_BUNDLES_PB_CAROUSEL_PB_CAROUSEL__VIEWPORT = `${PARAGRAPHS_BUNDLES_PB_CAROUSEL} .${PB_CAROUSEL__VIEWPORT}`;

  const PB_CAROUSEL__VIEWPORT_OWNED_WRAPPER = `:scope > .${PB_CAROUSEL__WRAPPER}`;
  const PB_CAROUSEL__VIEWPORT_OWNED_SLIDES = `:scope > .${PB_CAROUSEL__WRAPPER} > .${PB_CAROUSEL__SLIDES}`;
  const PB_CAROUSEL__VIEWPORT_OWNED_SLIDE = `:scope > .${PB_CAROUSEL__WRAPPER} > .${PB_CAROUSEL__SLIDES} > .${PB_CAROUSEL__SLIDE}`;
  const PB_CAROUSEL__VIEWPORT_OWNED_DOTS = `:scope > .${PB_CAROUSEL__BOTTOM_BAR} > .${PB_CAROUSEL__DOTS}`;
  const PB_CAROUSEL__VIEWPORT_OWNED_PREV = `:scope > .${PB_CAROUSEL__OPTIONS_BAR} > .${PB_NAV__PREV}`;
  const PB_CAROUSEL__VIEWPORT_OWNED_NEXT = `:scope > .${PB_CAROUSEL__OPTIONS_BAR} > .${PB_NAV__NEXT}`;
  const PB_CAROUSEL__VIEWPORT_OWNED_PLAY_PAUSE = `:scope > .${PB_CAROUSEL__BOTTOM_BAR} > .${PB_CAROUSEL__PLAY_PAUSE}`;

  const ONCE_PB_PARAGRAPH_BUNDLE_CAROUSEL_VIEWPORT =
    'pb-paragraph-bundle-carousel-viewport';

  /**
   * The rotation interval used when the configured one is out of range.
   */
  const DEFAULT_INTERVAL = 5000;

  /**
   * The rotation interval for a slide time setting.
   *
   * 0 turns rotation off; a value outside 1000-15000 ms falls back to 5000.
   *
   * @param {number} slideTime - The configured slide time in milliseconds.
   * @return {number} The interval in milliseconds, 0 when rotation is off.
   */
  function autoplayInterval(slideTime) {
    if (slideTime === 0) {
      return 0;
    }
    return slideTime >= 1000 && slideTime <= 15000
      ? slideTime
      : DEFAULT_INTERVAL;
  }

  /**
   * Creates the state object for a carousel instance.
   *
   * @param {HTMLElement} viewport - L3 carousel host element.
   * @return {Object|undefined} Carousel state or undefined when invalid.
   */
  function createState(viewport) {
    const wrapper = viewport.querySelector(PB_CAROUSEL__VIEWPORT_OWNED_WRAPPER);
    const itemsContainer = viewport.querySelector(
      PB_CAROUSEL__VIEWPORT_OWNED_SLIDES,
    );

    if (!wrapper || !itemsContainer) {
      return undefined;
    }

    const items = viewport.querySelectorAll(PB_CAROUSEL__VIEWPORT_OWNED_SLIDE);
    const nextButton = viewport.querySelector(PB_CAROUSEL__VIEWPORT_OWNED_NEXT);
    const prevButton = viewport.querySelector(PB_CAROUSEL__VIEWPORT_OWNED_PREV);
    const playPauseButton = viewport.querySelector(
      PB_CAROUSEL__VIEWPORT_OWNED_PLAY_PAUSE,
    );
    const announcer = viewport.querySelector(
      `:scope > .${PB_CAROUSEL__ANNOUNCER}`,
    );
    const { dataset } = itemsContainer;
    const breakpoints = Number.parseInt(dataset.breakpoints, 10) || 0;

    const config = {
      rawOrientation: dataset.orientation,
      orientation: 'horizontal',
      breakpoints,
      itemsSmall: Number.parseInt(dataset.smallScreen, 10) || 1,
      itemsBig: Number.parseInt(dataset.bigScreen, 10) || 1,
      totalSlides: Number.parseInt(dataset.totalSlides, 10) || 0,
      slideTime: Number.parseInt(dataset.slideTime, 10) || 0,
      gap: Number.parseInt(dataset.gap, 10) || 0,
      looping: dataset.carouselLoop === '1',
      navigation: dataset.navigation || 'arrows',
    };

    return {
      viewport,
      wrapper,
      itemsContainer,
      items,
      nextButton,
      prevButton,
      playPauseButton,
      announcer,
      config,
      pageIndex: 0,
      centerOffset: 0,
      // Set by a user action (arrows, dots, keys, swipe) so the next layout
      // pass announces the new slides. Timer and resize passes stay silent.
      announceNext: false,
      // The autoplay controller (shared paragraphs_bundles/autoplay).
      rotation: null,
      // The swipe controller (shared paragraphs_bundles/swipe).
      swipe: null,
      // The page and page count last reported by pb:slidechange, so resize
      // passes that show the same page stay silent.
      reportedPage: -1,
      reportedTotal: -1,
    };
  }

  /**
   * The media query of one breakpoint stylesheet.
   *
   * @param {number} breakpoint - The breakpoint in pixels, such as 992.
   * @return {MediaQueryList} The list that matches below the breakpoint.
   */
  function breakpointQuery(breakpoint) {
    return window.matchMedia(`(max-width: ${breakpoint / 16 - 0.00125}rem)`);
  }

  /**
   * Asks the same question as the breakpoint stylesheets.
   *
   * Each `paragraph-bundle-carousel-pb-NNN.css` switches at
   * `max-width: (NNN / 16 - 0.00125)rem`, so the script asks that media query
   * rather than comparing `innerWidth` to NNN: at exactly NNN pixels the two
   * used to disagree, and with a larger browser font size a rem is no longer
   * 16 pixels.
   *
   * @param {number} breakpoint - The breakpoint in pixels, such as 992.
   * @return {boolean} True if the viewport is below the breakpoint.
   */
  function belowBreakpoint(breakpoint) {
    return breakpointQuery(breakpoint).matches;
  }

  /**
   * Resolves the current orientation based on viewport width and settings.
   *
   * @param {Object} state - The carousel state object.
   * @return {string} The resolved orientation.
   */
  function resolveOrientation(state) {
    const raw = state.config.rawOrientation;
    const bp = state.config.breakpoints;

    if (raw === 'vertical') {
      return 'vertical';
    }
    if (raw === 'hybrid' && belowBreakpoint(bp)) {
      return 'vertical';
    }
    return 'horizontal';
  }

  /**
   * Checks if the current viewport is considered a small screen.
   *
   * @param {Object} state - The carousel state object.
   * @return {boolean} True if viewport is at or below the breakpoint.
   */
  function isSmallScreen(state) {
    return belowBreakpoint(state.config.breakpoints);
  }

  /**
   * Gets the size of an item based on orientation.
   *
   * @param {HTMLElement} item - The carousel item element.
   * @param {boolean} isVertical - Whether the carousel is in vertical mode.
   * @return {number} The item height or width.
   */
  function getItemSize(item, isVertical) {
    return isVertical ? item.offsetHeight : item.offsetWidth;
  }

  /**
   * Gets where an item starts along the slide axis, as laid out by the browser.
   *
   * Positions are measured rather than summed from sizes and the gap setting,
   * so margins a theme puts on the slides, the CSS gap and any other spacing
   * are all counted. In RTL the axis runs from the right edge, so the result
   * grows with the slide index in both directions.
   *
   * @param {HTMLElement} item - The carousel item element.
   * @param {boolean} isVertical - Whether the carousel is in vertical mode.
   * @return {number} The item's start position in pixels.
   */
  function getItemStart(item, isVertical) {
    if (isVertical) {
      return item.offsetTop;
    }
    return getComputedStyle(item).direction === 'rtl'
      ? -(item.offsetLeft + item.offsetWidth)
      : item.offsetLeft;
  }

  /**
   * Gets the length from the start of one item to the end of another.
   *
   * @param {HTMLElement} first - The first item.
   * @param {HTMLElement} last - The last item.
   * @param {boolean} isVertical - Whether the carousel is in vertical mode.
   * @return {number} The span in pixels, including the spacing between them.
   */
  function getSpan(first, last, isVertical) {
    return (
      getItemStart(last, isVertical) +
      getItemSize(last, isVertical) -
      getItemStart(first, isVertical)
    );
  }

  /**
   * Calculates the number of visible items based on viewport and settings.
   *
   * @param {Object} state - The carousel state object.
   * @return {number} The number of items visible at once.
   */
  function getItemsVisible(state) {
    const isVertical = state.config.orientation === 'vertical';
    const isHybrid = state.config.rawOrientation === 'hybrid';
    const smallScreen = isSmallScreen(state);

    const max = smallScreen ? state.config.itemsSmall : state.config.itemsBig;

    if (isVertical) {
      return Math.min(max, state.items.length);
    }

    if (isHybrid && smallScreen) {
      return Math.min(max, state.items.length);
    }

    if (smallScreen) {
      return Math.min(max, state.items.length);
    }

    const containerSize = state.wrapper.offsetWidth;
    let count = 0;

    for (let i = 0; i < state.items.length; i++) {
      if (getSpan(state.items[0], state.items[i], false) > containerSize) {
        break;
      }
      count += 1;
      if (count >= max) {
        break;
      }
    }

    return Math.max(1, count);
  }

  /**
   * Counts the pages at the current number of visible items.
   *
   * @param {Object} state - The carousel state object.
   * @return {number} The page count.
   */
  function getTotalPages(state) {
    return Math.ceil(state.config.totalSlides / getItemsVisible(state));
  }

  /**
   * Gets the currently visible items based on page index.
   *
   * @param {Object} state - The carousel state object.
   * @return {HTMLElement[]} Array of visible item elements.
   */
  function getVisibleItems(state) {
    const itemsVisible = getItemsVisible(state);
    const start = state.pageIndex * itemsVisible;
    return Array.from(state.items).slice(start, start + itemsVisible);
  }

  /**
   * Calculates the scroll offset for the current page.
   *
   * @param {Object} state - The carousel state object.
   * @return {number} The offset in pixels.
   */
  function getGroupOffset(state) {
    const itemsVisible = getItemsVisible(state);
    const isVertical = state.config.orientation === 'vertical';
    const start = Math.min(
      state.pageIndex * itemsVisible,
      state.items.length - 1,
    );
    if (start <= 0) {
      return 0;
    }
    return (
      getItemStart(state.items[start], isVertical) -
      getItemStart(state.items[0], isVertical)
    );
  }

  /**
   * Sets the wrapper size based on visible items.
   *
   * @param {Object} state - The carousel state object.
   */
  function setWrapperSize(state) {
    const itemsVisible = getItemsVisible(state);
    if (!state.items.length) {
      return;
    }

    const visibleItems = getVisibleItems(state);
    if (!visibleItems.length) {
      return;
    }

    if (state.config.orientation === 'vertical') {
      // The frame is as tall as the tallest page, not the current one, so
      // paging (including autoplay) never resizes the carousel and the
      // content below it stays put. Shorter pages show the next items faded.
      const items = Array.from(state.items);
      let tallestPage = 0;
      for (let start = 0; start < items.length; start += itemsVisible) {
        const page = items.slice(start, start + itemsVisible);
        const pageHeight = getSpan(page[0], page[page.length - 1], true);
        tallestPage = Math.max(tallestPage, pageHeight);
      }
      state.wrapper.style.maxHeight = `${tallestPage}px`;
      state.wrapper.style.height = '';
      state.wrapper.style.maxWidth = '';
      state.centerOffset = 0;
    } else {
      const totalWidth = getSpan(
        visibleItems[0],
        visibleItems[visibleItems.length - 1],
        false,
      );
      const wrapperWidth = state.wrapper.offsetWidth;

      if (totalWidth > 0 && totalWidth <= wrapperWidth) {
        state.centerOffset = Math.max(0, (wrapperWidth - totalWidth) / 2);
      } else {
        state.centerOffset = 0;
      }

      state.wrapper.style.maxWidth = '';
      state.wrapper.style.width = '';
      state.wrapper.style.maxHeight = '';
    }

    if (state.wrapper.style.visibility !== 'visible') {
      state.wrapper.style.visibility = 'visible';
      state.wrapper.classList.add(PB_IS_VISIBLE);
    }
  }

  /**
   * Scrolls to the current page position.
   *
   * @param {Object} state - The carousel state object.
   */
  function scrollToPage(state) {
    const offset = getGroupOffset(state);
    const centering = state.centerOffset || 0;
    const transform = centering - offset;

    if (state.config.orientation === 'vertical') {
      state.itemsContainer.style.transform = `translateY(${-offset}px)`;
    } else {
      // The next slides wait on the left in RTL, so the track moves right.
      const rtl = getComputedStyle(state.itemsContainer).direction === 'rtl';
      state.itemsContainer.style.transform = `translateX(${rtl ? -transform : transform}px)`;
    }
  }

  /**
   * Marks an arrow disabled or enabled without hiding it.
   *
   * @param {HTMLElement|null} button - The arrow button.
   * @param {boolean} disabled - Whether the arrow is at an end.
   */
  function setArrowDisabled(button, disabled) {
    if (!button) {
      return;
    }
    button.classList.toggle('pb-is-disabled', disabled);
    if (disabled) {
      button.setAttribute('aria-disabled', 'true');
    } else {
      button.removeAttribute('aria-disabled');
    }
  }

  /**
   * Updates navigation button visibility.
   *
   * @param {Object} state - The carousel state object.
   */
  function updateNavVisibility(state) {
    if (
      state.config.navigation !== 'arrows' &&
      state.config.navigation !== 'both'
    ) {
      return;
    }

    const maxPage = getTotalPages(state) - 1;

    // Without looping, an arrow at the end stays in place but is disabled,
    // so the controls never shift and the visitor can see where they are.
    // aria-disabled (not the disabled attribute) keeps a focused arrow
    // focused when the last click brings it to the end.
    const atStart = !state.config.looping && state.pageIndex === 0;
    const atEnd = !state.config.looping && state.pageIndex >= maxPage;
    setArrowDisabled(state.prevButton, atStart);
    setArrowDisabled(state.nextButton, atEnd);
  }

  /**
   * Announces the currently visible slides to screen readers.
   *
   * Only a user action announces (state.announceNext); the autoplay timer,
   * resizes and the first layout never write to the live region, so a
   * rotating carousel does not interrupt a screen reader every few seconds.
   *
   * @param {Object} state - The carousel state object.
   * @param {number} start - Start index of visible items.
   * @param {number} end - End index of visible items.
   */
  function announceVisible(state, start, end) {
    if (!state.announcer || !state.announceNext) {
      return;
    }
    state.announceNext = false;
    const total = state.config.totalSlides;
    const last = Math.min(end, total);
    state.announcer.textContent =
      last - start <= 1
        ? Drupal.t('Showing slide @current of @total', {
            '@current': start + 1,
            '@total': total,
          })
        : Drupal.t('Showing slides @start to @end of @total', {
            '@start': start + 1,
            '@end': last,
            '@total': total,
          });
  }

  /**
   * Updates the entire carousel layout and state.
   *
   * @param {Object} state - The carousel state object.
   */
  function updateLayout(state) {
    state.config.orientation = resolveOrientation(state);
    state.swipe?.setAxis(
      state.config.orientation === 'vertical' ? 'both' : 'x',
    );

    const smallScreen = isSmallScreen(state);
    state.wrapper.classList.toggle(PB_U_SMALL_SCREEN, smallScreen);
    state.wrapper.classList.toggle(PB_U_LARGE_SCREEN, !smallScreen);

    setWrapperSize(state);

    const itemsVisible = getItemsVisible(state);
    const start = state.pageIndex * itemsVisible;
    const end = start + itemsVisible;
    // The middle item of the visible set is the "current" one, so a theme can
    // emphasize it. A short last page centres on the items it really shows.
    const shown = Math.max(Math.min(end, state.items.length) - start, 1);
    const current = start + Math.floor((shown - 1) / 2);

    state.items.forEach((item, i) => {
      const isActive = i >= start && i < end;
      item.classList.toggle(PB_IS_ACTIVE, isActive);
      item.classList.toggle(PB_IS_INACTIVE, !isActive);
      item.classList.toggle(PB_IS_CURRENT, i === current);
      item.setAttribute('aria-hidden', String(!isActive));
      // Off-page slides are also removed from the tab order / a11y tree.
      item.toggleAttribute('inert', !isActive);
    });

    if (
      state.config.navigation === 'dots' ||
      state.config.navigation === 'both'
    ) {
      const dotsContainer = state.viewport.querySelector(
        PB_CAROUSEL__VIEWPORT_OWNED_DOTS,
      );
      const dots =
        dotsContainer?.querySelectorAll(`.${PB_CAROUSEL__DOT}`) ?? [];

      dots.forEach((dot, index) => {
        const isActive = index === state.pageIndex;
        dot.classList.toggle(PB_IS_ACTIVE, isActive);
        dot.setAttribute('aria-current', isActive ? 'true' : 'false');
      });
    }

    updateNavVisibility(state);
    announceVisible(state, start, end);
    scrollToPage(state);

    // One place shows a page, so timer ticks, user moves and a page count
    // change on resize all report through pb:slidechange.
    const totalPages = getTotalPages(state);
    if (
      state.pageIndex !== state.reportedPage ||
      totalPages !== state.reportedTotal
    ) {
      state.reportedPage = state.pageIndex;
      state.reportedTotal = totalPages;
      state.rotation?.slideChanged(state.pageIndex, totalPages);
    }
  }

  /**
   * Advances to the next slide page.
   *
   * @param {Object} state - The carousel state object.
   */
  function nextSlide(state) {
    const totalPages = getTotalPages(state);

    if (state.pageIndex < totalPages - 1) {
      state.pageIndex += 1;
    } else {
      state.pageIndex = state.config.looping ? 0 : totalPages - 1;
    }

    updateLayout(state);
  }

  /**
   * Goes to the previous slide page.
   *
   * @param {Object} state - The carousel state object.
   */
  function prevSlide(state) {
    const maxPage = getTotalPages(state) - 1;

    if (state.pageIndex > 0) {
      state.pageIndex -= 1;
    } else {
      state.pageIndex = state.config.looping ? maxPage : 0;
    }

    updateLayout(state);
  }

  /**
   * Clamps the page index to valid bounds after resize.
   *
   * @param {Object} state - The carousel state object.
   */
  function clampPageIndex(state) {
    const maxPage = getTotalPages(state) - 1;
    state.pageIndex = Math.min(state.pageIndex, Math.max(0, maxPage));
  }

  /**
   * Runs a page change the visitor asked for (arrow, dot, key or swipe).
   *
   * The change is announced and the rotation timer starts again from zero
   * through the shared controller, which fires pb:timerrestart, so the new
   * page gets a full interval. Every hold still applies: restart() does not
   * start the timer while paused, hovered, focused, off screen or hidden.
   *
   * @param {Object} state - The carousel state object.
   * @param {Function} move - Changes the page, for example nextSlide.
   */
  function userMove(state, move) {
    state.announceNext = true;
    move(state);
    state.rotation.restart();
  }

  /**
   * Binds click events to navigation buttons.
   *
   * @param {Object} state - The carousel state object.
   * @param {AbortSignal} signal - Abort signal for listeners.
   */
  function bindNavigation(state, signal) {
    state.nextButton?.addEventListener(
      'click',
      () => {
        if (state.nextButton.getAttribute('aria-disabled') === 'true') {
          return;
        }
        userMove(state, nextSlide);
      },
      { signal },
    );

    state.prevButton?.addEventListener(
      'click',
      () => {
        if (state.prevButton.getAttribute('aria-disabled') === 'true') {
          return;
        }
        userMove(state, prevSlide);
      },
      { signal },
    );
  }

  /**
   * Binds the touch swipe (shared paragraphs_bundles/swipe).
   *
   * A finger moving left (right in RTL, or up on a vertical carousel) shows
   * the next page.
   * Up and down swipes count only while the carousel is vertical; a
   * horizontal carousel leaves vertical drags to page scrolling.
   *
   * The swipe axis follows the orientation: `both` for a vertical carousel,
   * `x` otherwise. It is set here from the orientation at setup, and
   * updateLayout() moves it with setAxis() when a hybrid carousel crosses its
   * breakpoint, on the same listeners.
   *
   * @param {Object} state - The carousel state object.
   * @param {AbortSignal} signal - Abort signal for listeners.
   */
  function bindSwipe(state, signal) {
    state.swipe = swipe(state.wrapper, signal, {
      axis: resolveOrientation(state) === 'vertical' ? 'both' : 'x',
      onSwipe(direction, step) {
        const isVerticalSwipe = direction === 'up' || direction === 'down';
        if (isVerticalSwipe && state.config.orientation !== 'vertical') {
          return;
        }
        userMove(state, step > 0 ? nextSlide : prevSlide);
      },
    });
  }

  /**
   * Creates dot navigation elements.
   *
   * The dots are rebuilt only when the page count changes, so a relayout
   * never takes keyboard focus away from a dot.
   *
   * @param {Object} state - The carousel state object.
   */
  function createDots(state) {
    const navigationType = state.config.navigation;
    const dotsContainer = state.viewport.querySelector(
      PB_CAROUSEL__VIEWPORT_OWNED_DOTS,
    );

    if (!dotsContainer) {
      return;
    }

    if (navigationType !== 'dots' && navigationType !== 'both') {
      dotsContainer.replaceChildren();
      return;
    }

    const totalPages = getTotalPages(state);
    if (
      dotsContainer.querySelectorAll(`:scope > .${PB_CAROUSEL__DOT}`).length ===
      totalPages
    ) {
      return;
    }
    const dots = [];

    for (let i = 0; i < totalPages; i++) {
      const dot = document.createElement('button');
      dot.className = `${PB_CAROUSEL__DOT} control-btn`;
      dot.setAttribute(
        'aria-label',
        Drupal.t('Go to slide group @n', { '@n': i + 1 }),
      );
      dot.setAttribute('type', 'button');
      dot.dataset.slideGroup = String(i);
      dots.push(dot);
    }

    dotsContainer.replaceChildren(...dots);
  }

  /**
   * Binds dot navigation via event delegation.
   *
   * @param {Object} state - The carousel state object.
   * @param {AbortSignal} signal - Abort signal for listeners.
   */
  function bindDots(state, signal) {
    const dotsContainer = state.viewport.querySelector(
      PB_CAROUSEL__VIEWPORT_OWNED_DOTS,
    );
    if (!dotsContainer) {
      return;
    }

    dotsContainer.addEventListener(
      'click',
      (event) => {
        const dot = event.target.closest(`.${PB_CAROUSEL__DOT}`);
        if (!dot || !dotsContainer.contains(dot)) {
          return;
        }

        const groupIndex = Number.parseInt(dot.dataset.slideGroup ?? '', 10);
        if (Number.isNaN(groupIndex)) {
          return;
        }

        userMove(state, () => {
          state.pageIndex = groupIndex;
          updateLayout(state);
        });
      },
      { signal },
    );
  }

  /**
   * Creates the rotation (shared paragraphs_bundles/autoplay).
   *
   * The controller owns the timer and every hold: the Play/Pause button,
   * reduced motion (starts paused; turning it on mid-visit pauses), the
   * pointer over the slides, keyboard focus anywhere in the carousel, less
   * than 30% of the carousel on screen, and a hidden tab. Only a real
   * (trusted) Play press while focus is inside lifts the focus hold; a
   * Pattern calling play.click() toggles pause but never lifts it.
   *
   * @param {Object} state - The carousel state object.
   * @param {AbortSignal} signal - Abort signal for listeners.
   */
  function bindAutoplay(state, signal) {
    state.rotation = autoplay.create(state.viewport, signal, {
      interval: autoplayInterval(state.config.slideTime),
      onTick: () => nextSlide(state),
      button: state.playPauseButton,
      hoverTarget: state.wrapper,
      focusRoot:
        state.viewport.closest(PARAGRAPHS_BUNDLES_PB_CAROUSEL) ||
        state.viewport,
      visibleRatio: 0.3,
      classes: { playing: 'pb-is-playing', paused: 'pb-is-paused' },
      labels: {
        play: Drupal.t('Play carousel'),
        pause: Drupal.t('Pause carousel'),
      },
    });
  }

  /**
   * Moves focus to the first slide of the page now shown.
   *
   * A slide carries no tabindex in the template, so it gets tabindex -1 the
   * first time it takes focus here, and the abort removes it again.
   *
   * @param {Object} state - The carousel state object.
   * @param {AbortSignal} signal - Abort signal for the clean-up.
   */
  function focusFirstActiveSlide(state, signal) {
    const slide = getVisibleItems(state)[0];
    if (!slide) {
      return;
    }
    if (!slide.hasAttribute('tabindex')) {
      slide.setAttribute('tabindex', '-1');
      signal.addEventListener(
        'abort',
        () => slide.removeAttribute('tabindex'),
        { once: true },
      );
    }
    // The slides move by transform, so the page must not scroll as well.
    slide.focus({ preventScroll: true });
  }

  /**
   * Binds keyboard navigation events (shared paragraphs_bundles/keyboard).
   *
   * The arrow keys of the current orientation move one page (Left and Right
   * follow the reading direction on right-to-left pages); Home and End go to
   * the first and last page. Without looping, the ends hold.
   *
   * A key pressed with focus inside a slide that the move makes inert would
   * drop focus to the document body, so focus moves to the first slide of
   * the new page, as the slideshow and 3D carousel do. Focus on the carousel
   * region itself, or in a slide still shown, stays where it is.
   *
   * @param {Object} state - The carousel state object.
   * @param {AbortSignal} signal - Abort signal for listeners.
   */
  function bindKeyboard(state, signal) {
    const carouselRoot = state.viewport.closest(PARAGRAPHS_BUNDLES_PB_CAROUSEL);
    if (!carouselRoot) {
      return;
    }

    carouselRoot.addEventListener(
      'keydown',
      (event) => {
        const { activeElement } = document;
        if (!(activeElement instanceof HTMLElement)) {
          return;
        }

        const activeCarouselRoot = activeElement.closest(
          PARAGRAPHS_BUNDLES_PB_CAROUSEL,
        );
        if (
          activeElement !== carouselRoot &&
          activeCarouselRoot !== carouselRoot
        ) {
          return;
        }

        // Leave arrow keys to form fields and editable text inside a slide.
        if (
          activeElement.isContentEditable ||
          activeElement.closest('input, textarea, select')
        ) {
          return;
        }

        const next = keyboard.rovingIndex(
          event,
          getTotalPages(state),
          state.pageIndex,
          {
            orientation: state.config.orientation,
            loop: state.config.looping,
          },
        );
        if (next === null) {
          return;
        }
        event.preventDefault();
        const focusedSlide = Array.from(state.items).find((item) =>
          item.contains(activeElement),
        );
        userMove(state, () => {
          state.pageIndex = next;
          updateLayout(state);
        });
        if (focusedSlide?.inert) {
          focusFirstActiveSlide(state, signal);
        }
      },
      { signal },
    );
  }

  /**
   * Sets up one carousel.
   *
   * @param {HTMLElement} viewport - L3 carousel host element.
   * @param {AbortSignal} signal - The widget's signal from attachWidgets().
   */
  function setup(viewport, signal) {
    const state = createState(viewport);
    if (!state) {
      return;
    }

    bindAutoplay(state, signal);
    bindNavigation(state, signal);
    bindKeyboard(state, signal);
    bindSwipe(state, signal);
    bindDots(state, signal);

    const relayout = debounce(
      () => {
        updateLayout(state);
        clampPageIndex(state);
        createDots(state);
        updateLayout(state);
      },
      200,
      signal,
    );

    // The wrapper's size drives the layout, and so do the slides' own sizes:
    // a late web font or theme stylesheet can resize the slides while the
    // wrapper keeps its box, which would leave page one off-centre. A layout
    // pass moves the track, sets wrapper styles and toggles state classes. The
    // small-screen class can resize slides (max-width in the module CSS and
    // some Patterns), but it follows the breakpoint query only, so every pass
    // sets the same value: at most one extra relayout, then the observer is
    // quiet. The breakpoint query is watched too: orientation and items per
    // page follow the window width, which can cross the breakpoint while a
    // fixed-width wrapper keeps its size.
    const resizeObserver = new ResizeObserver(relayout);
    resizeObserver.observe(state.wrapper);
    state.items.forEach((item) => resizeObserver.observe(item));
    signal.addEventListener('abort', () => resizeObserver.disconnect(), {
      once: true,
    });
    if (state.config.breakpoints > 0) {
      breakpointQuery(state.config.breakpoints).addEventListener(
        'change',
        relayout,
        { signal },
      );
    }

    let settleTimer = 0;
    signal.addEventListener('abort', () => clearTimeout(settleTimer), {
      once: true,
    });
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (signal.aborted) {
          return;
        }
        updateLayout(state);
        createDots(state);
        settleTimer = setTimeout(() => {
          updateLayout(state);
        }, 100);
      });
    });
  }

  Drupal.behaviors.paragraphCarouselBundle = attachWidgets({
    onceId: ONCE_PB_PARAGRAPH_BUNDLE_CAROUSEL_VIEWPORT,
    selector: PARAGRAPHS_BUNDLES_PB_CAROUSEL_PB_CAROUSEL__VIEWPORT,
    setup,
  });
})(Drupal);
