/**
 * @file
 * Pattern Shoreline for the Parallax: writes the values its CSS reads.
 *
 * @param {Object} Drupal
 *   The Drupal global object.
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
    motion.onReducedMotionChange(signal, queue);
    update();
  };

  Drupal.behaviors.pbPatternParallaxShoreline = attachWidgets({
    onceId: 'pb-pattern-parallax-shoreline',
    selector: '.pb-pattern--parallax-shoreline',
    setup,
  });
})(Drupal);
