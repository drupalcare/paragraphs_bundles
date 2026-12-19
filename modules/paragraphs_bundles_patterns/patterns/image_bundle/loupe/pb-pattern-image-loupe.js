/**
 * @file
 * Pattern Loupe for the Image: the magnifying glass.
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  const { attachWidgets, cssUrl } = Drupal.paragraphsBundles;
  const FINE_POINTER = '(hover: hover) and (pointer: fine)';
  const MIN_RATIO = 1.4;
  const MAX_ZOOM = 3;

  /**
   * Reads the image candidates of a srcset attribute.
   *
   * @param {string} srcset
   *   The srcset value.
   *
   * @return {Array<{url: string, width: number}>}
   *   Each candidate's absolute URL and its w descriptor, 0 when it has none.
   */
  const candidates = (srcset) => {
    const list = [];
    let rest = srcset;
    while (rest) {
      rest = rest.replace(/^[\s,]+/, '');
      if (!rest) {
        break;
      }
      let url = rest.match(/^\S+/)[0];
      rest = rest.slice(url.length);
      let descriptors = '';
      if (url.endsWith(',')) {
        url = url.replace(/,+$/, '');
      } else {
        const end = rest.indexOf(',');
        descriptors = end < 0 ? rest : rest.slice(0, end);
        rest = end < 0 ? '' : rest.slice(end + 1);
      }
      const width = descriptors.match(/(?:^|\s)(\d+)w(?:\s|$)/);
      try {
        list.push({
          url: new URL(url, document.baseURI).href,
          width: width ? Number(width[1]) : 0,
        });
      } catch {
        // An unparsable candidate is skipped, as the browser skips it.
      }
    }
    return list;
  };

  /**
   * Finds the largest file of the set the browser chose the shown photo from.
   *
   * @param {HTMLImageElement} image
   *   The shown image.
   *
   * @return {{url: string, width: number}}
   *   The file's URL and pixel width; the shown file when no set lists it.
   */
  const largest = (image) => {
    const picture = image.parentElement;
    const sources =
      picture && picture.matches('picture')
        ? [...picture.querySelectorAll(':scope > source')]
        : [];
    const shown = { url: image.currentSrc, width: image.naturalWidth };
    const chosen = [...sources, image]
      .map((element) => candidates(element.getAttribute('srcset') || ''))
      .find((set) => set.some((candidate) => candidate.url === shown.url));
    return (chosen || []).reduce(
      (best, candidate) => (candidate.width > best.width ? candidate : best),
      shown,
    );
  };

  /**
   * Sets up one pattern instance.
   *
   * @param {HTMLElement} root
   *   The pattern's outer element.
   * @param {AbortSignal} signal
   *   Removes the lens and its listeners when aborted.
   */
  const setup = (root, signal) => {
    const wrapper = root.querySelector('.pb-image__wrapper');
    const image = wrapper && wrapper.querySelector('img');
    if (!image) {
      return;
    }

    const lens = document.createElement('span');
    lens.className = 'pb-pattern-loupe';
    lens.setAttribute('aria-hidden', 'true');
    wrapper.append(lens);
    signal.addEventListener('abort', () => lens.remove(), { once: true });

    let active = false;
    let file = { url: '', width: 0 };

    /**
     * Tells whether the photo's largest file is large enough to enlarge.
     *
     * @return {boolean} Whether the lens may show.
     */
    const canMagnify = () => {
      const { width } = image.getBoundingClientRect();
      if (!image.complete || !image.currentSrc) {
        return false;
      }
      file = largest(image);
      return (
        window.matchMedia(FINE_POINTER).matches &&
        width > 0 &&
        file.width / width >= MIN_RATIO
      );
    };

    /**
     * Moves the lens to the pointer and shows that part of the photo.
     *
     * @param {PointerEvent} event - The pointer event.
     */
    const place = (event) => {
      const box = image.getBoundingClientRect();
      const shell = wrapper.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      const inside = x >= 0 && y >= 0 && x <= box.width && y <= box.height;
      lens.classList.toggle('pb-is-active', inside);
      if (!inside) {
        return;
      }

      const size = lens.offsetWidth;
      const zoom = Math.min(file.width / box.width, MAX_ZOOM);
      // The lens sits at the inline start, which is the right edge in RTL.
      const rtl = getComputedStyle(wrapper).direction === 'rtl';
      const origin = rtl ? shell.width - size : 0;
      const moveX = box.left - shell.left + x - size / 2 - origin;
      const moveY = box.top - shell.top + y - size / 2;

      lens.style.transform = `translate(${moveX}px, ${moveY}px)`;
      lens.style.backgroundSize = `${box.width * zoom}px ${box.height * zoom}px`;
      lens.style.backgroundPosition = `${size / 2 - x * zoom}px ${size / 2 - y * zoom}px`;
    };

    const mark = () =>
      wrapper.classList.toggle('pb-pattern-can-magnify', canMagnify());
    const sizeWatch = new ResizeObserver(mark);
    sizeWatch.observe(image);
    image.addEventListener('load', mark, { signal });
    window.matchMedia(FINE_POINTER).addEventListener('change', mark, {
      signal,
    });
    signal.addEventListener(
      'abort',
      () => {
        sizeWatch.disconnect();
        wrapper.classList.remove('pb-pattern-can-magnify');
      },
      { once: true },
    );

    wrapper.addEventListener(
      'pointerenter',
      (event) => {
        if (event.pointerType === 'touch' || !canMagnify()) {
          return;
        }
        active = true;
        lens.style.backgroundImage = cssUrl(file.url);
        place(event);
      },
      { signal },
    );

    wrapper.addEventListener(
      'pointermove',
      (event) => {
        if (active) {
          place(event);
        }
      },
      { signal },
    );

    wrapper.addEventListener(
      'pointerleave',
      () => {
        active = false;
        lens.classList.remove('pb-is-active');
      },
      { signal },
    );
  };

  Drupal.behaviors.pbPatternImageLoupe = attachWidgets({
    onceId: 'pb-pattern-image-loupe',
    selector: '.paragraphs-bundles.pb-image.pb-pattern--image-loupe',
    setup,
  });
})(Drupal);
