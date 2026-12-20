/**
 * @file
 * Paragraph Bundle Parallax.
 *
 * Parallax scrolling with breakpoint gating, reduced-motion respect, and
 * scroll-reveal visibility on section text.
 *
 * The lifecycle comes from Drupal.paragraphsBundles.attachWidgets() and the
 * reduced-motion check from Drupal.paragraphsBundles.motion. The page-wide
 * scroll and resize listeners stay shared: one pair serves every section on
 * the page, added with the first section and removed with the last.
 *
 * Filename:     paragraph-bundle-parallax.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 */
// phpcs:disable Drupal.NamingConventions.UpperCaseConstant
// phpcs:disable Generic.PHP.UpperCaseConstant
// phpcs:disable Squiz.WhiteSpace.OperatorSpacing

((Drupal) => {
  const { attachWidgets, motion } = Drupal.paragraphsBundles;

  const PARAGRAPHS_BUNDLES = 'paragraphs-bundles';
  const PB_PARALLAX_SECTION = 'pb-parallax-section';
  const PB_PARALLAX__BG = 'pb-parallax__bg';
  const PB_IS_VISIBLE = 'pb-is-visible';
  const PARALLAX_CSS = 'parallax-css';

  const PARAGRAPHS_BUNDLES_PB_PARALLAX_SECTION = `.${PARAGRAPHS_BUNDLES}.${PB_PARALLAX_SECTION}`;
  const PB_PARALLAX_SECTION_OWNED_INNER = ':scope > .pb-ui-inner';

  const ONCE_PB_PARAGRAPH_BUNDLE_PARALLAX = 'pb-paragraph-bundle-parallax';

  const PAGE_LISTENER_OPTIONS = { passive: true };

  /**
   * The sections that get a JavaScript transform (not `parallax-css`).
   *
   * @type {Set<HTMLElement>}
   */
  const activeSections = new Set();

  /** @type {boolean} */
  let listening = false;

  /** @type {boolean} */
  let ticking = false;

  /**
   * @param {HTMLElement} element
   *   The parallax section root to check.
   *
   * @return {boolean}
   *   FALSE when reduced motion is requested or the window is not wider than
   *   the section's breakpoint, TRUE otherwise.
   */
  const shouldRunParallax = (element) => {
    if (motion.reducedMotion()) {
      return false;
    }

    const breakpoint = element.getAttribute('data-breakpoint');
    if (!breakpoint || breakpoint === 'all') {
      return true;
    }

    const bp = parseInt(breakpoint, 10);
    if (Number.isFinite(bp)) {
      return window.innerWidth > bp;
    }

    return true;
  };

  /**
   * @param {HTMLElement} element
   *   The parallax section root to measure.
   *
   * @return {boolean}
   *   TRUE when any part of the element is inside the window's height.
   */
  const isInViewport = (element) => {
    const rect = element.getBoundingClientRect();
    const windowHeight =
      window.innerHeight || document.documentElement.clientHeight;

    return rect.bottom > 0 && rect.top < windowHeight;
  };

  /**
   * @param {HTMLElement} element
   *   The parallax section root whose background is reset.
   */
  const resetBackgroundStyles = (element) => {
    const bgEl = element.querySelector(`.${PB_PARALLAX__BG}`);
    if (!(bgEl instanceof HTMLElement)) {
      return;
    }

    bgEl.style.transform = '';
    bgEl.style.filter = '';
    bgEl.style.opacity = '';
  };

  /**
   * @param {HTMLElement} element
   *   The parallax section root to update.
   */
  const updateParallax = (element) => {
    if (!shouldRunParallax(element)) {
      resetBackgroundStyles(element);
      return;
    }

    const bgEl = element.querySelector(`.${PB_PARALLAX__BG}`);
    if (!(bgEl instanceof HTMLElement)) {
      return;
    }

    if (!isInViewport(element)) {
      resetBackgroundStyles(element);
      return;
    }

    const speed =
      parseFloat(element.getAttribute('data-parallax-speed') || '') || 0.6;
    const effect = element.getAttribute('data-parallax-effect') || 'translate';

    const scrollPosition = window.scrollY;
    const windowHeight = window.innerHeight;
    const elementRect = element.getBoundingClientRect();
    const elementTop = elementRect.top + scrollPosition;
    const offset =
      (scrollPosition + windowHeight - elementTop) * speed -
      windowHeight * speed;

    bgEl.style.transform = '';
    bgEl.style.filter = '';
    bgEl.style.opacity = '';

    switch (effect) {
      case 'translate':
        bgEl.style.transform = `translateY(${offset}px)`;
        break;

      case 'blur': {
        const blurAmount = Math.min(Math.abs(offset) / 100, 10);
        bgEl.style.filter = `blur(${blurAmount}px)`;
        break;
      }

      case 'fade':
      case 'opacity': {
        const opacity = Math.max(1 - Math.abs(offset) / 1000, 0);
        bgEl.style.opacity = String(opacity);
        break;
      }

      case 'scale': {
        const scaleAmount = Math.max(1 + Math.abs(offset) / 1000, 1);
        bgEl.style.transform = `scale(${scaleAmount})`;
        break;
      }

      case 'rotate': {
        const rotateAmount = Math.max(-8, Math.min(8, offset / 10));
        bgEl.style.transform = `rotate(${rotateAmount}deg)`;
        break;
      }

      case 'legacy':
        break;

      default:
        bgEl.style.transform = `translateY(${offset}px)`;
        break;
    }
  };

  /**
   * @return {void}
   */
  const processAllElements = () => {
    activeSections.forEach((element) => {
      updateParallax(element);
    });
  };

  /**
   * @return {void}
   */
  const handleScroll = () => {
    if (ticking) {
      return;
    }

    window.requestAnimationFrame(() => {
      processAllElements();
      ticking = false;
    });
    ticking = true;
  };

  /**
   * Adds the page-wide listeners with the first transformed section.
   *
   * @return {void}
   */
  const ensureGlobalListeners = () => {
    if (listening) {
      return;
    }

    window.addEventListener('scroll', handleScroll, PAGE_LISTENER_OPTIONS);
    window.addEventListener('resize', handleScroll, PAGE_LISTENER_OPTIONS);
    listening = true;
  };

  /**
   * Removes the page-wide listeners once no transformed section is left.
   *
   * @return {void}
   */
  const teardownGlobalListeners = () => {
    if (activeSections.size > 0 || !listening) {
      return;
    }

    window.removeEventListener('scroll', handleScroll, PAGE_LISTENER_OPTIONS);
    window.removeEventListener('resize', handleScroll, PAGE_LISTENER_OPTIONS);
    listening = false;
    ticking = false;
  };

  /**
   * @param {HTMLElement} element
   *   The parallax section root to start tracking.
   */
  const registerSection = (element) => {
    activeSections.add(element);
    ensureGlobalListeners();
    updateParallax(element);
  };

  /**
   * @param {HTMLElement} element
   *   The parallax section root to stop tracking.
   */
  const unregisterSection = (element) => {
    activeSections.delete(element);
    resetBackgroundStyles(element);
    teardownGlobalListeners();
  };

  /**
   * Toggles the reveal class on the section text while it is on screen.
   *
   * Runs for every section, `parallax-css` ones included, with no scroll math.
   *
   * @param {HTMLElement} root
   *   The section.
   * @param {AbortSignal} signal
   *   The section's signal.
   */
  const observeVisibility = (root, signal) => {
    const inner = root.querySelector(PB_PARALLAX_SECTION_OWNED_INNER);
    if (!(inner instanceof HTMLElement)) {
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        inner.classList.toggle(PB_IS_VISIBLE, entry.isIntersecting);
      });
    });
    observer.observe(root);

    signal.addEventListener(
      'abort',
      () => {
        observer.disconnect();
        inner.classList.remove(PB_IS_VISIBLE);
      },
      { once: true },
    );
  };

  /**
   * Sets up one parallax section.
   *
   * @param {HTMLElement} root
   *   The section.
   * @param {AbortSignal} signal
   *   Aborted when the section is detached.
   */
  const setup = (root, signal) => {
    observeVisibility(root, signal);

    // A parallax-css section is moved by its stylesheet; it never gets a
    // JavaScript transform.
    if (root.classList.contains(PARALLAX_CSS)) {
      return;
    }

    registerSection(root);
    // Reduced motion turned on during a visit resets the background at once,
    // not on the next scroll.
    motion.onReducedMotionChange(signal, () => updateParallax(root));
    signal.addEventListener('abort', () => unregisterSection(root), {
      once: true,
    });
  };

  /**
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.paragraphBundleParallax = attachWidgets({
    onceId: ONCE_PB_PARAGRAPH_BUNDLE_PARALLAX,
    selector: PARAGRAPHS_BUNDLES_PB_PARALLAX_SECTION,
    setup,
  });
})(Drupal);
