/**
 * @file
 * Paragraphs Bundles: focus trap, inert background and focus hand-off.
 *
 * The tabbable elements come from core's tabbable library (core/tabbable,
 * exposed as window.tabbable, used the same way by core's
 * misc/tabbingmanager.js), read at every key press so content that changes
 * while a dialog is open is always counted. PB keeps no focusable-selector
 * list of its own.
 *
 * This file owns focus trapping, the inert background and the hand-off of
 * focus out of a closing region: no bundle or pattern keeps a focusable
 * selector list or a trap of its own.
 *
 * Browser APIs: the inert property
 * (https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/inert,
 * Baseline since April 2023), Element.focus() with preventScroll
 * (https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/focus).
 *
 * Filename:     pb-focus.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 * @param {Object} root0
 *   Core's tabbable library (window.tabbable).
 * @param {Function} root0.tabbable
 *   Returns the tabbable elements inside a container.
 */

((Drupal, { tabbable }) => {
  Drupal.paragraphsBundles = Drupal.paragraphsBundles || {};

  /**
   * Focuses an element if it is still in the document.
   *
   * @param {HTMLElement|null|undefined} element
   *   The element.
   */
  const focusIfConnected = (element) => {
    if (element && element.isConnected && typeof element.focus === 'function') {
      element.focus();
    }
  };

  Drupal.paragraphsBundles.focus = {
    /**
     * Keeps Tab and Shift+Tab inside a container until released.
     *
     * @param {HTMLElement} container
     *   The dialog or panel that holds focus. Give it tabindex="-1" so it
     *   can hold focus itself when it has nothing tabbable.
     * @param {AbortSignal} signal
     *   The widget's signal; aborting it releases the trap without moving
     *   focus.
     * @param {object} [options]
     *   Options.
     * @param {HTMLElement} [options.initialFocus]
     *   Where focus goes first; default the first tabbable element, else the
     *   container.
     * @param {HTMLElement|false} [options.returnFocus]
     *   Where focus goes on release; default the element that had focus when
     *   the trap started; FALSE leaves focus where it is.
     * @param {Function} [options.onEscape]
     *   Called with the keydown event when Escape is pressed.
     *
     * @return {Function}
     *   Releases the trap and returns focus.
     */
    trapFocus(container, signal, options = {}) {
      const { initialFocus, returnFocus, onEscape } = options;
      const previous = document.activeElement;
      const local = new AbortController();

      const onKeydown = (event) => {
        if (event.key === 'Escape' && onEscape) {
          onEscape(event);
          return;
        }
        if (event.key !== 'Tab') {
          return;
        }
        const list = tabbable(container);
        if (list.length === 0) {
          event.preventDefault();
          focusIfConnected(container);
          return;
        }
        const first = list[0];
        const last = list[list.length - 1];
        const active = document.activeElement;
        const outside = !container.contains(active);
        if (event.shiftKey && (outside || active === first)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (outside || active === last)) {
          event.preventDefault();
          first.focus();
        }
      };

      document.addEventListener('keydown', onKeydown, { signal: local.signal });
      signal?.addEventListener('abort', () => local.abort(), {
        once: true,
        signal: local.signal,
      });

      focusIfConnected(initialFocus || tabbable(container)[0] || container);

      return () => {
        if (local.signal.aborted) {
          return;
        }
        local.abort();
        if (returnFocus !== false) {
          focusIfConnected(returnFocus || previous);
        }
      };
    },

    /**
     * Makes everything outside an element inert, keeping earlier inert state.
     *
     * Walks from the element up to the body and marks every sibling branch
     * inert, remembering what each had before, so a branch a theme or another
     * widget had already made inert stays inert after restore().
     *
     * @param {HTMLElement} element
     *   The open dialog or lightbox.
     *
     * @return {Function}
     *   Restores every touched element to its previous inert value.
     */
    inertOutside(element) {
      /** @type {Map<HTMLElement, boolean>} */
      const previous = new Map();
      const makeInert = (node) => {
        if (node instanceof HTMLElement && !previous.has(node)) {
          previous.set(node, node.inert);
          node.inert = true;
        }
      };

      let branch = element;
      while (branch.parentElement && branch !== document.body) {
        const keep = branch;
        Array.from(branch.parentElement.children).forEach((sibling) => {
          if (sibling !== keep) {
            makeInert(sibling);
          }
        });
        branch = branch.parentElement;
      }

      return () => {
        previous.forEach((wasInert, node) => {
          node.inert = wasInert;
        });
        previous.clear();
      };
    },

    /**
     * Moves focus out of a region that is about to close or become inert.
     *
     * A focused element inside an inert region loses focus to the body, which
     * strands keyboard users, so focus goes to the trigger instead. The
     * trigger is required: a caller always names where focus goes, and
     * calling without one throws, so a missing hand-off is found while
     * building instead of stranding a visitor. A trigger that a third party
     * has removed from the document is not focused.
     *
     * @param {HTMLElement} region
     *   The region that closes.
     * @param {HTMLElement} trigger
     *   Where focus goes: the control that closed the region, or another
     *   focusable element outside it.
     *
     * @throws {TypeError}
     *   When trigger is not an element.
     */
    moveFocusOutOfClosingRegion(region, trigger) {
      if (!(trigger instanceof HTMLElement)) {
        throw new TypeError(
          'moveFocusOutOfClosingRegion() needs a trigger element.',
        );
      }
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !region.contains(active)) {
        return;
      }
      if (trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    },
  };
})(Drupal, window.tabbable);
