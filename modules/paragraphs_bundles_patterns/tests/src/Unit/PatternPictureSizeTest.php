<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles_patterns\Unit;

use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Yaml\Yaml;

/**
 * No Pattern ships a picture at its original size.
 *
 * Every picture is drawn through an image style or a responsive image style.
 * Where responsive is not possible (a background image) the Pattern names a
 * fixed style. Parallax Patterns are the one exception (owner, 2026-12-05).
 * scripts/check-pattern-pictures.py checks the same rule (C1) without Drupal.
 */
#[Group('paragraphs_bundles')]
final class PatternPictureSizeTest extends TestCase {

  /**
   * Every pictures entry avoids the original-size style and view modes.
   */
  public function testNoOriginalSize(): void {
    $files = glob(dirname(__DIR__, 3) . '/patterns/*/*/pattern.yml');
    $this->assertNotEmpty($files, 'No pattern.yml files found.');
    $bad = [];
    foreach ($files as $file) {
      $definition = Yaml::parseFile($file);
      foreach ($definition['pictures'] ?? [] as $slot => $entry) {
        $view_mode = (string) ($entry['view_mode'] ?? '');
        if ($view_mode === 'pb_media_parallax') {
          continue;
        }
        if (($entry['style'] ?? NULL) === 'pb_original_size' || str_starts_with($view_mode, 'pb_media_original')) {
          $bad[] = basename(dirname($file, 2)) . '/' . basename(dirname($file)) . ': ' . $slot;
        }
      }
    }
    $this->assertSame([], $bad, 'These Pattern pictures ship the original size.');
  }

}
