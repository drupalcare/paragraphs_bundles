/**
 * @file
 * Provides accordion functionality for paragraph bundle.
 *
 * Expands and collapses accordion sections, keeps their ARIA state true, and
 * supports several accordions (and nested ones) on a page. Built on the
 * Paragraphs Bundles shared base: attachWidgets() owns the lifecycle,
 * collapse owns the height motion (reversible at any moment, no timers), and
 * motion answers the reduced-motion question.
 *
 * Filename:     paragraph-bundle-accordion.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  const { attachWidgets, collapse, motion } = Drupal.paragraphsBundles;

  const PARAGRAPHS_BUNDLES = 'paragraphs-bundles';
  const PB_ACCORDION = 'pb-accordion';
  const PB_ACCORDION__SECTIONS = 'pb-accordion__sections';
  const PB_ACCORDION__ITEM = 'pb-accordion__item';
  const PB_ACCORDION__BUTTON = 'pb-accordion__button';
  const PB_ACCORDION__HEADING = 'pb-accordion__heading';
  const PB_ACCORDION__PANE = 'pb-accordion__pane';
  const PB_ACCORDION__TOGGLE_ALL = 'pb-accordion__toggle-all';
  const PB_GRID__EXPAND_BUTTON = 'pb-grid__expand-button';
  const PB_ICON_TOGGLE = 'pb-icon-toggle';
  const PB_ICON_TOGGLE__PLUS = 'pb-icon-toggle__plus';
  const PB_ICON_TOGGLE__MINUS = 'pb-icon-toggle__minus';
  const PB_IS_ACTIVE = 'pb-is-active';
  const PB_IS_INACTIVE = 'pb-is-inactive';
  const PB_IS_EXPAND_ALL = 'pb-is-expand-all';
  const PB_IS_COLLAPSE_ALL = 'pb-is-collapse-all';
  const PB_U_OPEN_FIRST = 'pb-u-open-first';

  /** `.paragraphs-bundles.pb-accordion` */
  const PARAGRAPHS_BUNDLES_PB_ACCORDION = `.${PARAGRAPHS_BUNDLES}.${PB_ACCORDION}`;

  /** `.paragraphs-bundles.pb-accordion .pb-accordion__sections` */
  const PARAGRAPHS_BUNDLES_PB_ACCORDION_PB_ACCORDION__SECTIONS = `${PARAGRAPHS_BUNDLES_PB_ACCORDION} .${PB_ACCORDION__SECTIONS}`;

  /** Direct accordion items owned by one sections host. */
  const PB_ACCORDION__SECTIONS_OWNED_ITEM = `:scope > .${PB_ACCORDION__ITEM}`;

  /** Section toggle buttons owned by one sections host (each in its heading). */
  const PB_ACCORDION__SECTIONS_OWNED_BUTTON = `:scope > .${PB_ACCORDION__ITEM} > .${PB_ACCORDION__HEADING} > .${PB_ACCORDION__BUTTON}`;

  /** Expand/collapse-all control owned by one sections host. */
  const PB_ACCORDION__SECTIONS_OWNED_TOGGLE_ALL = `:scope > .${PB_GRID__EXPAND_BUTTON} .${PB_ACCORDION__TOGGLE_ALL}`;

  /** The section button of one item. */
  const PB_ACCORDION__ITEM_OWNED_BUTTON = `:scope > .${PB_ACCORDION__HEADING} > .${PB_ACCORDION__BUTTON}`;

  /** The pane of one item. */
  const PB_ACCORDION__ITEM_OWNED_PANE = `:scope > .${PB_ACCORDION__PANE}`;

  /**
   * Sets up one accordion (one sections host).
   *
   * @param {HTMLElement} accordionContainer
   *   The `.pb-accordion__sections` element.
   * @param {AbortSignal} signal
   *   Aborted when the accordion is detached on unload.
   */
  const setup = (accordionContainer, signal) => {
    const paragraphsBundlesPbAccordion = accordionContainer.closest(
      PARAGRAPHS_BUNDLES_PB_ACCORDION,
    );
    if (!paragraphsBundlesPbAccordion) {
      return;
    }

    /**
     * Returns true when the item is a direct child of this widget root.
     *
     * @param {HTMLElement} item
     *   Accordion item element.
     *
     * @return {boolean}
     *   TRUE when this accordion owns the item.
     */
    const isOwnedItem = (item) => item.parentElement === accordionContainer;

    /**
     * Returns the button, pane and plus/minus icons of one item.
     *
     * @param {HTMLElement} item
     *   Accordion item element.
     *
     * @return {{button: HTMLElement|null, pane: HTMLElement|null, plus: HTMLElement|null, minus: HTMLElement|null}}
     *   The item's parts; any may be NULL.
     */
    const partsOf = (item) => {
      const button = item.querySelector(PB_ACCORDION__ITEM_OWNED_BUTTON);
      return {
        button,
        pane: item.querySelector(PB_ACCORDION__ITEM_OWNED_PANE),
        plus:
          button?.querySelector(
            `.${PB_ICON_TOGGLE} .${PB_ICON_TOGGLE__PLUS}`,
          ) ?? null,
        minus:
          button?.querySelector(
            `.${PB_ICON_TOGGLE} .${PB_ICON_TOGGLE__MINUS}`,
          ) ?? null,
      };
    };

    /**
     * Whether an item is open or on its way to open.
     *
     * The button's state, not the class: a pane that is still closing keeps
     * its active class until the close ends, and a click then must open it
     * again.
     *
     * @param {HTMLElement} item
     *   Accordion item element.
     *
     * @return {boolean}
     *   TRUE when open.
     */
    const isItemOpen = (item) => {
      const { button } = partsOf(item);
      return button
        ? button.getAttribute('aria-expanded') === 'true'
        : item.classList.contains(PB_IS_ACTIVE);
    };

    /**
     * Writes the active/inactive classes themes style.
     *
     * @param {HTMLElement} item
     *   Accordion item element.
     * @param {boolean} open
     *   Whether the item is active.
     */
    const setActiveClass = (item, open) => {
      item.classList.toggle(PB_IS_ACTIVE, open);
      item.classList.toggle(PB_IS_INACTIVE, !open);
    };

    /**
     * Opens or closes one item.
     *
     * Opening marks the item active first, so the pane is measured with its
     * open styles. Closing keeps it active until the pane has shut, so the
     * styles it closes from stay in place; a reopen before then cancels the
     * close and the class never drops.
     *
     * @param {HTMLElement} item
     *   Accordion item element.
     * @param {boolean} open
     *   TRUE to open, FALSE to close.
     */
    const setItemOpen = (item, open) => {
      const { button, pane, plus, minus } = partsOf(item);
      button?.setAttribute('aria-expanded', String(open));
      if (plus && minus) {
        plus.setAttribute('aria-hidden', String(open));
        minus.setAttribute('aria-hidden', String(!open));
      }
      if (open) {
        setActiveClass(item, true);
        if (pane) {
          collapse.open(pane, { signal });
        }
      } else if (pane) {
        collapse.close(pane, {
          signal,
          trigger: button,
          onDone: () => setActiveClass(item, false),
        });
      } else {
        setActiveClass(item, false);
      }
    };

    /**
     * Keeps the "Toggle all sections" button true to the sections.
     *
     * Its aria-expanded is true only while every section is open, and its
     * expand/collapse class (which picks the icon and the next action)
     * follows. Called after every change to a section, so opening or
     * closing one section by hand never leaves it stale.
     */
    const syncToggleAll = () => {
      const toggleAll = accordionContainer.querySelector(
        PB_ACCORDION__SECTIONS_OWNED_TOGGLE_ALL,
      );
      const wrapper = toggleAll?.closest(`.${PB_GRID__EXPAND_BUTTON}`);
      const buttons = Array.from(
        accordionContainer.querySelectorAll(
          PB_ACCORDION__SECTIONS_OWNED_BUTTON,
        ),
      );
      if (!toggleAll || !wrapper || buttons.length === 0) {
        return;
      }
      const allOpen = buttons.every(
        (button) => button.getAttribute('aria-expanded') === 'true',
      );
      wrapper.classList.toggle(PB_IS_EXPAND_ALL, !allOpen);
      wrapper.classList.toggle(PB_IS_COLLAPSE_ALL, allOpen);
      toggleAll.setAttribute('aria-expanded', String(allOpen));
    };

    /**
     * Writes a section's fragment to the address bar, if it has one.
     *
     * @param {HTMLElement} button
     *   The section button.
     */
    const updateFragment = (button) => {
      const slug = button.getAttribute('data-fragment');
      if (slug) {
        window.history.replaceState(null, '', `#${slug}`);
      }
    };

    /**
     * Opens one section and scrolls it into view (open-first, deep links).
     *
     * @param {HTMLElement} button
     *   The section button.
     */
    const openAccordionItem = (button) => {
      const item = button.closest(`.${PB_ACCORDION__ITEM}`);
      if (!item || !isOwnedItem(item) || isItemOpen(item)) {
        return;
      }
      setItemOpen(item, true);
      syncToggleAll();

      // Jump instead of gliding when the visitor asked for less motion.
      button.scrollIntoView({
        behavior: motion.reducedMotion() ? 'auto' : 'smooth',
        block: 'start',
      });
      updateFragment(button);
    };

    accordionContainer
      .querySelectorAll(PB_ACCORDION__SECTIONS_OWNED_BUTTON)
      .forEach((button) => {
        button.addEventListener(
          'click',
          () => {
            const item = button.closest(`.${PB_ACCORDION__ITEM}`);
            if (!item || !isOwnedItem(item)) {
              return;
            }
            setItemOpen(item, !isItemOpen(item));
            syncToggleAll();
            updateFragment(button);
          },
          { signal },
        );
      });

    accordionContainer
      .querySelectorAll(PB_ACCORDION__SECTIONS_OWNED_TOGGLE_ALL)
      .forEach((button) => {
        button.addEventListener(
          'click',
          () => {
            const wrapper = button.closest(`.${PB_GRID__EXPAND_BUTTON}`);
            if (!wrapper || wrapper.parentElement !== accordionContainer) {
              return;
            }
            const isExpanding = wrapper.classList.contains(PB_IS_EXPAND_ALL);
            accordionContainer
              .querySelectorAll(PB_ACCORDION__SECTIONS_OWNED_ITEM)
              .forEach((item) => {
                if (isItemOpen(item) !== isExpanding) {
                  setItemOpen(item, isExpanding);
                }
              });
            syncToggleAll();
          },
          { signal },
        );
      });

    // First state. Until here the server-rendered classes decide what shows
    // (paragraph-bundle-accordion.css, "Accordion Pane"). Without open-first,
    // a pane the server rendered open slides in, as it always has.
    const openFirst =
      paragraphsBundlesPbAccordion.classList.contains(PB_U_OPEN_FIRST);
    accordionContainer
      .querySelectorAll(PB_ACCORDION__SECTIONS_OWNED_ITEM)
      .forEach((item) => {
        const { pane } = partsOf(item);
        if (!pane) {
          return;
        }
        const startsOpen = isItemOpen(item);
        const slideIn =
          !openFirst &&
          startsOpen &&
          pane.getAttribute('aria-hidden') === 'false';
        collapse.init(pane, startsOpen && !slideIn);
        if (slideIn) {
          collapse.open(pane, { signal });
        }
      });

    if (openFirst) {
      const firstButton = accordionContainer.querySelector(
        PB_ACCORDION__SECTIONS_OWNED_BUTTON,
      );
      if (firstButton) {
        openAccordionItem(firstButton);
      }
    }

    if (window.location.hash) {
      const rawHash = window.location.hash.slice(1);
      let hash;
      // A malformed escape such as #%E0 makes decodeURIComponent throw a
      // URIError; compare the fragment as written instead.
      try {
        hash = decodeURIComponent(rawHash);
      } catch {
        hash = rawHash;
      }
      requestAnimationFrame(() => {
        if (signal.aborted) {
          return;
        }
        const button = Array.from(
          accordionContainer.querySelectorAll(
            PB_ACCORDION__SECTIONS_OWNED_BUTTON,
          ),
        ).find((candidate) => candidate.getAttribute('data-fragment') === hash);
        if (button) {
          openAccordionItem(button);
        }
      });
    }
  };

  /**
   * Drupal behavior for accordion functionality.
   *
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.paragraphsAccordionBundle = attachWidgets({
    onceId: 'pb-paragraph-bundle-accordion-sections',
    selector: PARAGRAPHS_BUNDLES_PB_ACCORDION_PB_ACCORDION__SECTIONS,
    setup,
  });
})(Drupal);
