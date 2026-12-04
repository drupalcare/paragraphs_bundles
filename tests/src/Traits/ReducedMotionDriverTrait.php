<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Traits;

/**
 * Starts Chrome with the reduced-motion preference forced on.
 *
 * For WebDriverTestBase tests. A test using it must assert that
 * matchMedia('(prefers-reduced-motion: reduce)') matches before relying on
 * it, so a switch Chrome does not honour fails loudly.
 */
trait ReducedMotionDriverTrait {

  /**
   * {@inheritdoc}
   *
   * Appends the reduced-motion switch to the existing Chrome arguments, so
   * nothing set through MINK_DRIVER_ARGS_WEBDRIVER is lost (same approach as
   * core's PerformanceTestTrait::doGetMinkDriverArgs()).
   */
  protected function getMinkDriverArgs() {
    $json = parent::getMinkDriverArgs();
    $args = is_string($json) && $json !== '' ? json_decode($json, TRUE) : NULL;
    if (!is_array($args) || ($args[0] ?? NULL) !== 'chrome') {
      // Not Chrome: the media query guard in the test fails with a clear
      // message instead of this method guessing another browser's switch.
      return $json;
    }
    // Needs checking: the switch name is unconfirmed against the Chromium
    // source; the matchMedia assertion in the test is the guard.
    $args[1]['goog:chromeOptions']['args'][] = '--force-prefers-reduced-motion';
    return json_encode($args);
  }

}
