/**
 * @file
 * Paragraph Bundle Tabs.
 *
 * Tab functionality with keyboard navigation, ARIA support, URL hash navigation,
 * and horizontal or vertical layouts.
 *
 * Built on the shared front-end base: attachWidgets (paragraphs_bundles/widget)
 * owns the lifecycle, keyboard.rovingIndex (paragraphs_bundles/keyboard) the
 * Arrow/Home/End keys and motion.reducedMotion (paragraphs_bundles/motion) the
 * scroll choice. A panel is shown or hidden by its aria-hidden attribute alone;
 * paragraph-bundle-tabs.css turns that into display.
 *
 * Filename:     paragraph-bundle-tabs.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 */
// phpcs:disable Drupal.NamingConventions.UpperCaseConstant
// phpcs:disable Generic.PHP.UpperCaseConstant
// phpcs:disable Squiz.WhiteSpace.OperatorSpacing

((Drupal) => {
  const { attachWidgets, keyboard, motion } = Drupal.paragraphsBundles;

  const PARAGRAPHS_BUNDLES = 'paragraphs-bundles';
  const PB_TABS = 'pb-tabs';
  const PB_TABS__TABSET = 'pb-tabs__tabset';
  const PB_TABS__TABLIST = 'pb-tabs__tablist';
  const PB_TABS__TAB = 'pb-tabs__tab';
  const PB_TABS__PANELS = 'pb-tabs__panels';
  const PB_TABS__PANEL = 'pb-tabs__panel';
  const PB_IS_ACTIVE = 'pb-is-active';
  const PB_U_VERTICAL_TABS = 'pb-u-vertical-tabs';

  /** `.paragraphs-bundles.pb-tabs` */
  const PARAGRAPHS_BUNDLES_PB_TABS = `.${PARAGRAPHS_BUNDLES}.${PB_TABS}`;

  /** `.paragraphs-bundles.pb-tabs .pb-tabs__tabset` */
  const PARAGRAPHS_BUNDLES_PB_TABS_PB_TABS__TABSET = `${PARAGRAPHS_BUNDLES_PB_TABS} .${PB_TABS__TABSET}`;

  /** Tab buttons owned by one tabset host. */
  const PB_TABS__TABSET_OWNED_TAB = `:scope > .${PB_TABS__TABLIST} > .${PB_TABS__TAB}`;

  /** Tab panels owned by one tabset host. */
  const PB_TABS__TABSET_OWNED_PANEL = `:scope > .${PB_TABS__PANELS} > .${PB_TABS__PANEL}`;

  const ONCE_PB_PARAGRAPH_BUNDLE_TABS_TABSET =
    'pb-paragraph-bundle-tabs-tabset';
  const ONCE_PB_PARAGRAPH_BUNDLE_TABS_GLOBAL_HASH =
    'pb-paragraph-bundle-tabs-global-hash';

  /**
   * Finds the tab a fragment names, by id or by data-fragment.
   *
   * @param {Iterable<HTMLElement>} buttons
   *   The tab buttons to search.
   * @param {string} fragment
   *   The fragment without its leading #.
   *
   * @return {HTMLElement|undefined}
   *   The matching tab button, if any.
   */
  const findTabForFragment = (buttons, fragment) =>
    Array.from(buttons).find(
      (candidate) =>
        candidate.id === fragment ||
        candidate.getAttribute('data-fragment') === fragment,
    );

  /**
   * Sets up one tabset.
   *
   * @param {HTMLElement} tabset
   *   The tabset host (`.pb-tabs__tabset`).
   * @param {AbortSignal} signal
   *   Removes every listener when the tabset is detached.
   */
  const setupTabset = (tabset, signal) => {
    const tabButtons = tabset.querySelectorAll(PB_TABS__TABSET_OWNED_TAB);
    const tabPanels = tabset.querySelectorAll(PB_TABS__TABSET_OWNED_PANEL);

    if (tabButtons.length === 0 || tabPanels.length === 0) {
      return;
    }

    const tablist = tabButtons[0].parentElement;

    /**
     * Hides all panels owned by this tabset.
     */
    const hideAllPanels = () => {
      tabPanels.forEach((panel) => {
        panel.setAttribute('aria-hidden', 'true');
      });
    };

    /**
     * Clears active state from all owned tab buttons.
     */
    const removeActiveFromTabs = () => {
      tabButtons.forEach((button) => {
        button.classList.remove(PB_IS_ACTIVE);
        button.setAttribute('tabindex', '-1');
        button.setAttribute('aria-selected', 'false');
        button.setAttribute('aria-expanded', 'false');
      });
    };

    /**
     * Activates a tab and its corresponding panel.
     *
     * @param {HTMLButtonElement} button - Tab control to activate.
     * @param {boolean} [moveFocus=true] - Whether focus moves to the tab.
     *   False when the page opens on a tab's address: the page loading is
     *   not the person choosing the tab, so focus stays where it was.
     */
    const activateTab = (button, moveFocus = true) => {
      if (button.parentElement?.parentElement !== tabset) {
        return;
      }

      const paneId = `${button.id}-pane`;
      const currentPanel = tabset.querySelector(`#${CSS.escape(paneId)}`);

      if (
        !currentPanel ||
        currentPanel.parentElement?.parentElement !== tabset
      ) {
        return;
      }

      hideAllPanels();
      removeActiveFromTabs();

      currentPanel.setAttribute('aria-hidden', 'false');

      button.classList.add(PB_IS_ACTIVE);
      button.setAttribute('tabindex', '0');
      button.setAttribute('aria-selected', 'true');
      button.setAttribute('aria-expanded', 'true');
      if (moveFocus) {
        button.focus();
      }

      const slug = button.getAttribute('data-fragment') || button.id;
      window.history.replaceState(null, '', `#${slug}`);
    };

    /**
     * Moves focus between owned tabs without selecting (manual activation).
     *
     * Vertical tablists use Up/Down, horizontal ones Left/Right, mirrored on
     * right-to-left pages (WAI-ARIA APG tabs pattern); Home and End go to the
     * first and last tab, and the arrows wrap.
     *
     * @param {KeyboardEvent} event - Keyboard event.
     * @param {number} currentIndex - Index of the focused tab.
     */
    const handleKeyboardNavigation = (event, currentIndex) => {
      const newIndex = keyboard.rovingIndex(
        event,
        tabButtons.length,
        currentIndex,
        {
          orientation: tabset.classList.contains(PB_U_VERTICAL_TABS)
            ? 'vertical'
            : 'horizontal',
          loop: true,
        },
      );
      if (newIndex === null) {
        return;
      }

      event.preventDefault();
      tabButtons.forEach((tabButton) => {
        tabButton.setAttribute('tabindex', '-1');
      });
      tabButtons[newIndex].setAttribute('tabindex', '0');
      tabButtons[newIndex].focus();
    };

    // Arrow keys move focus without selecting (manual activation), so the
    // focusable tab can be one that is not selected. When focus leaves the
    // tab list, the selected tab becomes the one Tab returns to.
    tablist.addEventListener(
      'focusout',
      (event) => {
        if (tablist.contains(event.relatedTarget)) {
          return;
        }
        tabButtons.forEach((tabButton) => {
          tabButton.setAttribute(
            'tabindex',
            tabButton.getAttribute('aria-selected') === 'true' ? '0' : '-1',
          );
        });
      },
      { signal },
    );

    tabButtons.forEach((button, index) => {
      button.addEventListener(
        'click',
        () => {
          activateTab(button);
        },
        { signal },
      );

      button.addEventListener(
        'keydown',
        (event) => {
          handleKeyboardNavigation(event, index);
        },
        { signal },
      );
    });

    const hash = window.location.hash.replace('#', '');
    if (hash) {
      const button = findTabForFragment(tabButtons, hash);
      if (button) {
        activateTab(button, false);
        button.scrollIntoView({ block: 'start' });
        return;
      }
    }

    tabPanels[0].setAttribute('aria-hidden', 'false');
  };

  /**
   * Opens the tab an in-page `#link` points to, anywhere on the page.
   *
   * One delegated listener on the document serves every tabset.
   *
   * @param {HTMLElement} root
   *   The document element (unused; the listener is on the document).
   * @param {AbortSignal} signal
   *   Removes the listener when detached.
   */
  const setupFragmentLinks = (root, signal) => {
    document.addEventListener(
      'click',
      (event) => {
        const anchor = event.target.closest('a[href^="#"]');
        if (!anchor) {
          return;
        }

        const linkHash = anchor.getAttribute('href').slice(1);
        if (!linkHash) {
          return;
        }

        let tabActivated = false;

        document
          .querySelectorAll(PARAGRAPHS_BUNDLES_PB_TABS_PB_TABS__TABSET)
          .forEach((tabset) => {
            const button = findTabForFragment(
              tabset.querySelectorAll(PB_TABS__TABSET_OWNED_TAB),
              linkHash,
            );

            if (button) {
              event.preventDefault();
              button.click();
              button.scrollIntoView({
                behavior: motion.reducedMotion() ? 'auto' : 'smooth',
                block: 'start',
              });
              tabActivated = true;
            }
          });

        if (tabActivated) {
          window.history.replaceState(null, '', `#${linkHash}`);
        }
      },
      { signal },
    );
  };

  const tabsets = attachWidgets({
    onceId: ONCE_PB_PARAGRAPH_BUNDLE_TABS_TABSET,
    selector: PARAGRAPHS_BUNDLES_PB_TABS_PB_TABS__TABSET,
    setup: setupTabset,
  });

  // The selector must be an Element: once() resolves a Document to an empty
  // list, which would silently never bind this listener.
  const fragmentLinks = attachWidgets({
    onceId: ONCE_PB_PARAGRAPH_BUNDLE_TABS_GLOBAL_HASH,
    selector: document.documentElement,
    setup: setupFragmentLinks,
  });

  /**
   * Drupal behavior for tabs functionality.
   *
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.paragraphBundleTabs = {
    attach(context, settings) {
      tabsets.attach(context, settings);
      fragmentLinks.attach(context, settings);
    },

    detach(context, settings, trigger) {
      tabsets.detach(context, settings, trigger);
      fragmentLinks.detach(context, settings, trigger);
    },
  };
})(Drupal);
