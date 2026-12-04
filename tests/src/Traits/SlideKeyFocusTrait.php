<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Traits;

/**
 * Drives slide keyboard moves and checks focus follows the active slide.
 *
 * For WebDriverTestBase tests of widgets whose keydown handler uses
 * js/pb-keyboard.js rovingIndex() and makes every other slide inert.
 */
trait SlideKeyFocusTrait {

  /**
   * Dispatches a keydown on the focused element.
   *
   * The handler reads event.key only and never isTrusted
   * (js/pb-keyboard.js rovingIndex()), so a script event drives it.
   *
   * @param string $key
   *   The KeyboardEvent key value.
   */
  protected function pressKey(string $key): void {
    $this->getSession()->executeScript(
      "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key: '" . $key . "', bubbles: true, cancelable: true}));",
    );
  }

  /**
   * Asserts slide $index alone is active, holds focus, and the rest are inert.
   *
   * @param string $slides
   *   CSS selector matching every slide of the widget, in order.
   * @param int $index
   *   Zero-based slide index.
   */
  protected function assertActiveAndFocused(string $slides, int $index): void {
    $all = "document.querySelectorAll('" . $slides . "')";
    $slide = $all . "[" . $index . "]";
    $this->assertJsCondition($slide . ".classList.contains('pb-is-active')");
    $this->assertJsCondition("document.activeElement === " . $slide);
    $this->assertJsCondition("document.activeElement !== document.body");
    $this->assertJsCondition(
      "[..." . $all . "].filter((s) => s.classList.contains('pb-is-active')).length === 1",
    );
    $this->assertJsCondition(
      "[..." . $all . "].every((s, i) => i === " . $index . " || s.inert)",
    );
  }

}
