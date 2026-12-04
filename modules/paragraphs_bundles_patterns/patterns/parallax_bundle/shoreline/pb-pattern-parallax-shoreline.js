/**
 * @file
 * Pattern Shoreline for the Parallax: writes the values its CSS reads.
 *
 * Writes --pb-pattern-enter and --pb-pattern-progress (0 to 1) on each section,
 * and marks every second section for the alternating card: nth-child cannot
 * see the order because a field wrapper can sit around each section.
 * With reduced motion on, both values are 1: the end state, with no movement.
 * It only reads positions and never touches PB's own parallax script.
 */

((Drupal) => {
  const { attachWidgets, motion } = Drupal.paragraphsBundles;
  const clamp = (value) => String(Math.min(1, Math.max(0, value)).toFixed(3));

  /**
   * Sets up the scroll values for one Pattern on the page.
   *
   * @param {HTMLElement} root
   *   The Pattern's root element.
   * @param {AbortSignal} signal
   *   Aborted when the root is detached.
   */
  const setup = (root, signal) => {
    const sections = root.querySelectorAll('.pb-parallax-section');
    let frame = 0;

    sections.forEach((section, index) => {
      section.classList.toggle('pb-pattern-alt', index % 2 === 1);
    });

    const update = () => {
      frame = 0;
      // Read on every frame, so a preference changed mid-visit applies.
      const reduced = motion.reducedMotion();
      const windowHeight = window.innerHeight;
      sections.forEach((section) => {
        const rect = section.getBoundingClientRect();
        const enter = reduced
          ? 1
          : (windowHeight - rect.top) / (windowHeight * 0.75);
        const progress = reduced
          ? 1
          : (windowHeight - rect.top) / (windowHeight + rect.height);
        section.style.setProperty('--pb-pattern-enter', clamp(enter));
        section.style.setProperty('--pb-pattern-progress', clamp(progress));
      });
    };

    const queue = () => {
      if (!frame) {
        frame = window.requestAnimationFrame(update);
      }
    };

    // Back to the look without this script: the CSS fallbacks apply again.
    signal.addEventListener(
      'abort',
      () => {
        window.cancelAnimationFrame(frame);
        sections.forEach((section) => {
          section.style.removeProperty('--pb-pattern-enter');
          section.style.removeProperty('--pb-pattern-progress');
          section.classList.remove('pb-pattern-alt');
        });
      },
      { once: true },
    );

    window.addEventListener('scroll', queue, { passive: true, signal });
    window.addEventListener('resize', queue, { passive: true, signal });
    // Shows the end state at once when reduced motion turns on, without
    // waiting for the next scroll.
    motion.onReducedMotionChange(signal, queue);
    update();
  };

  Drupal.behaviors.pbPatternParallaxShoreline = attachWidgets({
    onceId: 'pb-pattern-parallax-shoreline',
    selector: '.pb-pattern--parallax-shoreline',
    setup,
  });
})(Drupal);
