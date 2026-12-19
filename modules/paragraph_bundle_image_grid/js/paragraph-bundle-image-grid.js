/**
 * @file
 * Paragraph Bundle Image Grid.
 *
 * Lightbox gallery and grid item count class. Built on the Paragraphs Bundles
 * shared base: attachWidgets() owns the lifecycle, focus keeps Tab inside the
 * open lightbox, closes it on Escape, returns focus to the tile and makes the
 * rest of the page inert, keyboard maps the arrow keys (mirrored on
 * right-to-left pages), Home and End to an image, and motion replays the
 * fade-in. The aria-hidden attribute alone shows and hides the lightbox; the
 * stylesheet keys its display on it.
 *
 * Filename:     paragraph-bundle-image-grid.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 *
 * cspell:ignore Alaa Haddad
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  const { attachWidgets, focus, keyboard, motion } = Drupal.paragraphsBundles;

  const PARAGRAPHS_BUNDLES = 'paragraphs-bundles';
  const PB_IMAGE_GRID = 'pb-image-grid';
  const PB_IMAGE_GRID_SECTION = 'pb-image-grid-section';
  const PB_IMAGE_GRID__WRAPPER = 'pb-image-grid__wrapper';
  const PB_GRID__LIGHTBOX = 'pb-grid__lightbox';
  const PB_GRID__LIGHTBOX_CONTENT = 'pb-grid__lightbox-content';
  const PB_GRID__EXPAND = 'pb-grid__expand';
  const PB_GRID__CLOSE = 'pb-grid__close';
  const PB_MODAL__NEXT = 'pb-modal__next';
  const PB_MODAL__PREV = 'pb-modal__prev';

  const PARAGRAPHS_BUNDLES_PB_IMAGE_GRID_PB_IMAGE_GRID__WRAPPER = `.${PARAGRAPHS_BUNDLES}.${PB_IMAGE_GRID} .${PB_IMAGE_GRID__WRAPPER}`;
  const PARAGRAPHS_BUNDLES_PB_IMAGE_GRID_SECTION = `.${PARAGRAPHS_BUNDLES}.${PB_IMAGE_GRID_SECTION}`;
  const PB_IMAGE_GRID__WRAPPER_OWNED_PB_IMAGE_GRID_SECTION = `:scope > ${PARAGRAPHS_BUNDLES_PB_IMAGE_GRID_SECTION}`;

  /**
   * Sets up one image grid wrapper and its lightbox.
   *
   * @param {HTMLElement} wrapper
   *   The `.pb-image-grid__wrapper` element.
   * @param {AbortSignal} signal
   *   Removes every listener when the wrapper is detached on unload.
   */
  const setup = (wrapper, signal) => {
    const lightbox = wrapper.querySelector(`.${PB_GRID__LIGHTBOX}`);
    const modalContent = wrapper.querySelector(`.${PB_GRID__LIGHTBOX_CONTENT}`);
    if (
      !(lightbox instanceof HTMLElement) ||
      !(modalContent instanceof HTMLElement)
    ) {
      return;
    }

    lightbox.inert = true;

    let currentIndex = -1;
    let items = Array.from(
      wrapper.querySelectorAll(
        PB_IMAGE_GRID__WRAPPER_OWNED_PB_IMAGE_GRID_SECTION,
      ),
    );
    /**
     * Releases the focus trap; NULL while the lightbox is closed.
     *
     * @type {Function|null}
     */
    let releaseFocus = null;
    /**
     * Restores the inert state outside the lightbox; NULL while closed.
     *
     * @type {Function|null}
     */
    let restoreInert = null;
    /**
     * Counts lightbox moves; a full image that arrives late is dropped
     * unless it belongs to the latest one.
     *
     * @type {number}
     */
    let moveId = 0;
    /**
     * Full-size images requested so far, by URL.
     *
     * @type {Map<string, {done: boolean, ready: Promise<boolean>}>}
     */
    const fullImages = new Map();

    /**
     * @return {void}
     */
    const updateItemCountClass = () => {
      items = Array.from(
        wrapper.querySelectorAll(
          PB_IMAGE_GRID__WRAPPER_OWNED_PB_IMAGE_GRID_SECTION,
        ),
      );
      const itemCount = items.length;
      wrapper.className = wrapper.className.replace(
        /\bpb-image-grid--count-\d+\b/g,
        '',
      );
      wrapper.classList.add(`pb-image-grid--count-${itemCount}`);
    };

    /**
     * Returns the alt text of a tile's image, or an empty string.
     *
     * @param {HTMLElement} section - One image grid section.
     *
     * @return {string} The trimmed alt text.
     */
    const getTileAlt = (section) => {
      const image = section.querySelector('img');
      return image instanceof HTMLImageElement ? image.alt.trim() : '';
    };

    /**
     * Names an untitled tile's expand button by its image or its position.
     *
     * The template names a titled tile itself (data-pb-titled); every other
     * button would read "Enlarge image" N times in a list of buttons.
     *
     * @param {HTMLElement} button - The tile's expand button.
     *
     * @return {void}
     */
    const nameExpandButton = (button) => {
      if (button.hasAttribute('data-pb-titled')) {
        return;
      }
      const section = button.closest(PARAGRAPHS_BUNDLES_PB_IMAGE_GRID_SECTION);
      const index =
        section instanceof HTMLElement ? items.indexOf(section) : -1;
      if (index < 0) {
        return;
      }
      const alt = getTileAlt(items[index]);
      const label = alt
        ? Drupal.t('Enlarge image: @name', { '@name': alt })
        : Drupal.t('Enlarge image @current of @total', {
            '@current': index + 1,
            '@total': items.length,
          });
      button.setAttribute('aria-label', label);
      const hiddenText = button.querySelector('.visually-hidden');
      if (hiddenText) {
        hiddenText.textContent = label;
      }
    };

    /**
     * Announces which image the lightbox shows after a move.
     *
     * @return {void}
     */
    const announceCurrentImage = () => {
      if (currentIndex < 0) {
        return;
      }
      const alt = getTileAlt(items[currentIndex]);
      const args = {
        '@current': currentIndex + 1,
        '@total': items.length,
        '@name': alt,
      };
      Drupal.announce(
        alt
          ? Drupal.t('Image @current of @total: @name', args)
          : Drupal.t('Image @current of @total', args),
        'polite',
      );
    };

    /**
     * Fetches and decodes a full-size image once.
     *
     * @param {string} url - The full-size image URL.
     *
     * @return {{done: boolean, ready: Promise<boolean>}}
     *   The entry; ready settles TRUE once the image is decoded, FALSE when it
     *   failed (a failed URL is tried again on the next request).
     */
    const loadFullImage = (url) => {
      const known = fullImages.get(url);
      if (known) {
        return known;
      }
      const image = new Image();
      image.decoding = 'async';
      image.src = url;
      const entry = { done: false, ready: Promise.resolve(false) };
      entry.ready = image.decode().then(
        () => {
          entry.done = true;
          return true;
        },
        () => {
          fullImages.delete(url);
          return false;
        },
      );
      fullImages.set(url, entry);
      return entry;
    };

    /**
     * Starts loading the full images on either side of the current one.
     *
     * @return {void}
     */
    const preloadNeighbors = () => {
      if (currentIndex < 0 || items.length < 2) {
        return;
      }
      [1, -1].forEach((step) => {
        const url =
          items[
            (currentIndex + step + items.length) % items.length
          ].getAttribute('data-full-image-url') || '';
        if (url) {
          loadFullImage(url);
        }
      });
    };

    /**
     * @param {boolean} loading - TRUE while the full image is on its way.
     *
     * @return {void}
     */
    const setLoading = (loading) => {
      modalContent.classList.toggle('pb-is-loading', loading);
      if (loading) {
        modalContent.setAttribute('aria-busy', 'true');
      } else {
        modalContent.removeAttribute('aria-busy');
      }
    };

    /**
     * Shows the current tile, at its full-size image, in the lightbox.
     *
     * A full image not yet decoded starts as the tile's own loaded picture,
     * so the stage is never empty, and replaces it once ready.
     *
     * @return {void}
     */
    const updateModalContent = () => {
      const section = items[currentIndex];
      const fullImageUrl = section.getAttribute('data-full-image-url') || '';
      moveId += 1;
      const move = moveId;
      let pending = null;
      const clonedElement = section.cloneNode(true);
      if (!(clonedElement instanceof HTMLElement)) {
        return;
      }
      clonedElement.removeAttribute('id');
      clonedElement.querySelectorAll('[id]').forEach((element) => {
        element.removeAttribute('id');
      });
      clonedElement
        .querySelectorAll(`.${PB_GRID__EXPAND}`)
        .forEach((button) => {
          button.remove();
        });
      const imageElement = clonedElement.querySelector('img');
      if (imageElement instanceof HTMLImageElement && fullImageUrl) {
        const tileImage = section.querySelector('img');
        const placeholder =
          tileImage instanceof HTMLImageElement &&
          tileImage.complete &&
          tileImage.naturalWidth > 0
            ? tileImage.currentSrc || tileImage.src
            : '';
        const full = loadFullImage(fullImageUrl);
        if (!full.done) {
          pending = full;
        }
        // A responsive tile would keep choosing its small candidate over src.
        if (imageElement.parentElement instanceof HTMLPictureElement) {
          imageElement.parentElement
            .querySelectorAll(':scope > source')
            .forEach((source) => {
              source.remove();
            });
        }
        imageElement.removeAttribute('srcset');
        imageElement.removeAttribute('sizes');
        imageElement.src = pending && placeholder ? placeholder : fullImageUrl;
        imageElement.removeAttribute('height');
        imageElement.removeAttribute('width');
      }
      modalContent.replaceChildren(clonedElement);
      setLoading(Boolean(pending));
      // Flush styles so the fade-in below replays for every image.
      motion.forceReflow(modalContent);
      modalContent.style.opacity = '1';
      modalContent.classList.remove('pb-is-fade-in');
      requestAnimationFrame(() => modalContent.classList.add('pb-is-fade-in'));

      (pending ? pending.ready : Promise.resolve(false)).then((decoded) => {
        if (move !== moveId) {
          return;
        }
        if (
          decoded &&
          imageElement instanceof HTMLImageElement &&
          imageElement.getAttribute('src') !== fullImageUrl
        ) {
          imageElement.src = fullImageUrl;
        }
        setLoading(false);
        preloadNeighbors();
      });
    };

    /**
     * Moves the lightbox to an image and announces it.
     *
     * @param {number} index
     *   The index of the image in the grid.
     *
     * @return {void}
     */
    const showImage = (index) => {
      if (items.length === 0) {
        return;
      }
      currentIndex = index;
      updateModalContent();
      announceCurrentImage();
    };

    /**
     * Steps to the next or previous image, wrapping at either end.
     *
     * @param {number} step
     *   1 for the next image, -1 for the previous one.
     *
     * @return {void}
     */
    const stepImage = (step) => {
      if (items.length === 0) {
        return;
      }
      showImage((currentIndex + step + items.length) % items.length);
    };

    /**
     * Hides the lightbox and gives the page back.
     *
     * @param {boolean} returnFocus
     *   TRUE moves focus back to the tile and announces the close; FALSE (on
     *   unload) leaves focus alone.
     *
     * @return {void}
     */
    const hideLightbox = (returnFocus) => {
      if (!releaseFocus) {
        return;
      }

      // The tile sits in an inert branch while the lightbox is open, so the
      // page comes back first and focus returns to the tile after.
      restoreInert();
      restoreInert = null;

      lightbox.setAttribute('aria-hidden', 'true');
      lightbox.removeAttribute('aria-modal');
      lightbox.inert = true;
      wrapper.querySelectorAll(`.${PB_GRID__EXPAND}`).forEach((button) => {
        button.setAttribute('aria-expanded', 'false');
      });
      currentIndex = -1;
      moveId += 1;
      setLoading(false);

      if (returnFocus) {
        releaseFocus();
        Drupal.announce(Drupal.t('Image grid lightbox closed'), 'polite');
      }
      releaseFocus = null;
    };

    /**
     * Closes the lightbox from a control, Escape or the backdrop.
     *
     * @param {Event} event
     *   The click or key event that closes the lightbox.
     *
     * @return {void}
     */
    const closeLightbox = (event) => {
      hideLightbox(true);
      event.stopPropagation();
    };

    /**
     * @param {Event} event
     *   The click on an image tile; its currentTarget is the tile.
     *
     * @return {void}
     */
    const openLightbox = (event) => {
      const trigger = event.currentTarget;
      if (!(trigger instanceof HTMLElement) || releaseFocus) {
        return;
      }

      const section = trigger.closest(PARAGRAPHS_BUNDLES_PB_IMAGE_GRID_SECTION);
      if (!(section instanceof HTMLElement)) {
        return;
      }

      currentIndex = items.indexOf(section);
      if (currentIndex < 0) {
        return;
      }

      updateModalContent();
      trigger.setAttribute('aria-expanded', 'true');
      lightbox.setAttribute('aria-hidden', 'false');
      lightbox.setAttribute('aria-modal', 'true');
      lightbox.inert = false;

      restoreInert = focus.inertOutside(lightbox);

      // The lightbox is shown before the trap starts, so it can take focus.
      releaseFocus = focus.trapFocus(lightbox, signal, {
        initialFocus: lightbox,
        returnFocus: trigger,
        onEscape: closeLightbox,
      });

      Drupal.announce(Drupal.t('Image grid lightbox opened'), 'polite');
      event.stopPropagation();
    };

    /**
     * Moves through the images with the arrow keys, Home and End.
     *
     * Left and Right are mirrored on right-to-left pages. A form field inside
     * a tile keeps its own keys.
     *
     * @param {KeyboardEvent} event
     *   The keydown event from the open lightbox.
     *
     * @return {void}
     */
    const onLightboxKeydown = (event) => {
      if (!releaseFocus) {
        return;
      }
      const { target } = event;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.matches('input, textarea, select'))
      ) {
        return;
      }
      const index = keyboard.rovingIndex(event, items.length, currentIndex, {
        orientation: 'horizontal',
        loop: true,
      });
      if (index === null) {
        return;
      }
      event.preventDefault();
      showImage(index);
    };

    wrapper.querySelectorAll(`.${PB_GRID__EXPAND}`).forEach((button) => {
      if (lightbox.id) {
        button.setAttribute('aria-controls', lightbox.id);
      }
      nameExpandButton(button);
      button.addEventListener('click', openLightbox, { signal });
    });

    wrapper
      .querySelectorAll(`.${PB_MODAL__NEXT}, .${PB_MODAL__PREV}`)
      .forEach((button) => {
        button.addEventListener(
          'click',
          (event) => {
            stepImage(button.classList.contains(PB_MODAL__NEXT) ? 1 : -1);
            event.stopPropagation();
          },
          { signal },
        );
      });

    // The open lightbox covers the viewport; a click on it or on the content
    // box, and not on the image or a control, is a click on the backdrop.
    wrapper.addEventListener(
      'click',
      (event) => {
        const { target } = event;
        if (!(target instanceof Element)) {
          return;
        }

        if (
          target.closest(`.${PB_GRID__CLOSE}`) ||
          target === lightbox ||
          target === modalContent
        ) {
          closeLightbox(event);
        }
      },
      { signal },
    );

    lightbox.addEventListener('keydown', onLightboxKeydown, { signal });

    // Registered before any trap exists, so on unload this runs before the
    // trap's own abort handler, which then releases it without moving focus.
    signal.addEventListener('abort', () => hideLightbox(false), {
      once: true,
    });

    updateItemCountClass();
  };

  /**
   * Drupal behavior for the image grid bundle.
   *
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.paragraphBundleImageGrid = attachWidgets({
    onceId: 'pb-paragraph-bundle-image-grid-wrapper',
    selector: PARAGRAPHS_BUNDLES_PB_IMAGE_GRID_PB_IMAGE_GRID__WRAPPER,
    setup,
  });
})(Drupal);
