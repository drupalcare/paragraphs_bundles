/**
 * @file
 * Pattern Figures: numbers count up once.
 *
 * Without this script the tiles still turn and read as plain text. With
 * reduced motion on, the numbers show their final value and do not count.
 */

((Drupal) => {
  const { attachWidgets, motion } = Drupal.paragraphsBundles;
  const DURATION_MS = 1400;

  /**
   * Finds the number on a title's text node, plain digits only.
   *
   * @param {HTMLElement} title
   *   The title element.
   *
   * @return {{node: Text, value: number}|null}
   *   The text node and its number.
   */
  function numberNode(title) {
    const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.nodeValue.trim();
      if (text) {
        return /^\d+$/.test(text)
          ? { node: walker.currentNode, value: Number(text) }
          : null;
      }
    }
    return null;
  }

  /**
   * Sets up one Figures instance.
   *
   * @param {HTMLElement} root
   *   The Pattern's root.
   * @param {AbortSignal} signal
   *   Aborted when the root is detached.
   */
  const setup = (root, signal) => {
    const counters = [];
    root.querySelectorAll('.pb-3d-flip-box').forEach((card) => {
      const title = card.querySelector(
        '.pb-3d-flip-box__front .pb-content__title',
      );
      const found = title ? numberNode(title) : null;
      if (found) {
        counters.push({ ...found, frame: 0 });
      }
    });

    // Puts every number back to its final value and stops its frame loop.
    const settle = () => {
      counters.forEach((counter) => {
        window.cancelAnimationFrame(counter.frame);
        counter.frame = 0;
        counter.node.nodeValue = String(counter.value);
      });
    };

    const countUp = (counter) => {
      let start = 0;
      const step = (time) => {
        start = start || time;
        const progress = Math.min((time - start) / DURATION_MS, 1);
        const eased = 1 - (1 - progress) ** 3;
        counter.node.nodeValue = String(Math.round(counter.value * eased));
        counter.frame = progress < 1 ? window.requestAnimationFrame(step) : 0;
      };
      counter.node.nodeValue = '0';
      counter.frame = window.requestAnimationFrame(step);
    };

    let revealed = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          reveal();
        }
      },
      { threshold: 0.3 },
    );
    const reveal = () => {
      if (revealed) {
        return;
      }
      revealed = true;
      observer.disconnect();
      root.classList.add('pb-pattern-is-in');
      if (!motion.reducedMotion()) {
        counters.forEach(countUp);
      }
    };

    signal.addEventListener(
      'abort',
      () => {
        observer.disconnect();
        settle();
        root.classList.remove('pb-pattern-is-in');
      },
      { once: true },
    );

    // Reduced motion turned on later: show the final numbers at once.
    motion.onReducedMotionChange(signal, (reduced) => {
      if (reduced) {
        reveal();
        settle();
      }
    });

    if (motion.reducedMotion()) {
      reveal();
      return;
    }
    observer.observe(root);
  };

  Drupal.behaviors.pbPatternGridFigures = attachWidgets({
    onceId: 'pb-pattern-grid-figures',
    selector: '.pb-pattern--grid-figures',
    setup,
  });
})(Drupal);
