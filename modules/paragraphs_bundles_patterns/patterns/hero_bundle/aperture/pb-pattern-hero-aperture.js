/**
 * @file
 * Pattern Aperture: opens the photo when in view, title rises word by word.
 *
 * Without this script the photo and title show normally. The heading keeps
 * its full text as the accessible name; the built word spans are hidden from
 * assistive technology. With reduced motion on, the photo opens at once and
 * the title is not split.
 */

((Drupal) => {
  const { attachWidgets, motion } = Drupal.paragraphsBundles;
  const RTL_LETTER =
    /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
  const FIRST_LETTER = /\p{L}/u;

  /**
   * Wraps each word of a title's text in the two spans the CSS animates.
   *
   * @param {HTMLElement} title
   *   The `.pb-content__title` element.
   *
   * @return {Function}
   *   Puts the title back as it was.
   */
  function splitWords(title) {
    const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
      if (walker.currentNode.nodeValue.trim()) {
        nodes.push(walker.currentNode);
      }
    }
    const text = title.textContent.trim();
    if (!nodes.length || !text) {
      return () => {};
    }
    title.setAttribute('aria-label', text);
    // Word boxes run in the page's direction, so English on an Arabic page
    // printed back to front. The pieces follow the text's own direction.
    let setDir = false;
    const first = text.match(FIRST_LETTER);
    if (first) {
      const textDir = RTL_LETTER.test(first[0]) ? 'rtl' : 'ltr';
      if (window.getComputedStyle(title).direction !== textDir) {
        title.setAttribute('dir', textDir);
        setDir = true;
      }
    }
    const replaced = [];
    let index = 0;
    nodes.forEach((node) => {
      const fragment = document.createDocumentFragment();
      node.nodeValue.split(/(\s+)/).forEach((part) => {
        if (!part.trim()) {
          fragment.append(part);
          return;
        }
        const word = document.createElement('span');
        word.className = 'pb-pattern-word';
        word.setAttribute('aria-hidden', 'true');
        const inner = document.createElement('span');
        inner.textContent = part;
        inner.style.setProperty('--pb-pattern-i', String(index));
        index += 1;
        word.append(inner);
        fragment.append(word);
      });
      const pieces = Array.from(fragment.childNodes);
      node.replaceWith(fragment);
      replaced.push({ node, pieces });
    });

    return () => {
      replaced.forEach(({ node, pieces }) => {
        pieces[0].before(node);
        pieces.forEach((piece) => piece.remove());
      });
      title.removeAttribute('aria-label');
      if (setDir) {
        title.removeAttribute('dir');
      }
    };
  }

  /**
   * Sets up one Aperture instance.
   *
   * @param {HTMLElement} root
   *   The Pattern's root.
   * @param {AbortSignal} signal
   *   Aborted when the root is detached.
   */
  const setup = (root, signal) => {
    const title = root.querySelector('.pb-content__title');
    const restoreTitle =
      title && !motion.reducedMotion() ? splitWords(title) : () => {};
    root.setAttribute('data-pb-pattern-ready', '');

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          open();
        }
      },
      { threshold: 0.2 },
    );
    const open = () => {
      observer.disconnect();
      root.classList.add('pb-pattern-is-open');
    };

    signal.addEventListener(
      'abort',
      () => {
        observer.disconnect();
        restoreTitle();
        root.classList.remove('pb-pattern-is-open');
        root.removeAttribute('data-pb-pattern-ready');
      },
      { once: true },
    );

    // Reduced motion turned on before the photo came into view: open it now.
    motion.onReducedMotionChange(signal, (reduced) => {
      if (reduced) {
        open();
      }
    });

    if (motion.reducedMotion()) {
      open();
      return;
    }
    observer.observe(root);
  };

  Drupal.behaviors.pbPatternHeroAperture = attachWidgets({
    onceId: 'pb-pattern-hero-aperture',
    selector: '.pb-pattern--hero-aperture',
    setup,
  });
})(Drupal);
