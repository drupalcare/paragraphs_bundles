<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Traits;

/**
 * Swipes and turns a page right to left, for WebDriverTestBase tests.
 */
trait SwipeTrait {

  /**
   * Swipes one finger across an element.
   *
   * @param string $selector
   *   The element that listens for the swipe.
   * @param string $direction
   *   The way the finger moves, left or right.
   */
  private function swipe(string $selector, string $direction): void {
    $end = $direction === 'left' ? 100 : 300;
    $this->getSession()->executeScript(
      "[['pointerdown', 200], ['pointerup', $end]].forEach(([type, x]) => {"
      . "document.querySelector('$selector').dispatchEvent(new PointerEvent(type, {"
      . "pointerType: 'touch', isPrimary: true, pointerId: 7, clientX: x, clientY: 50, bubbles: true"
      . "}));"
      . "});",
    );
  }

  /**
   * Turns the page right to left and starts its widgets again.
   *
   * A widget may read the direction only when it starts.
   */
  private function turnPageRightToLeft(): void {
    $this->getSession()->executeScript(
      "Drupal.detachBehaviors(document, drupalSettings, 'unload');"
      . "document.documentElement.dir = 'rtl';"
      . "Drupal.attachBehaviors(document, drupalSettings);",
    );
  }

}
