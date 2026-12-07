<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles_apex\Unit;

use Drupal\paragraphs_bundles_apex\Picture\PbApexPictureViewModeKeeper;
use Drupal\paragraphs_bundles_apex\Picture\PbApexPictureViewModeMapper;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\TestCase;

/**
 * The mapper's sources and targets are modes the modules actually ship.
 *
 * Extends PHPUnit's TestCase for the reason PbApexRequirementsTest gives.
 *
 * @group paragraphs_bundles_apex
 */
#[Group('paragraphs_bundles_apex')]
final class PbApexPictureViewModeMapperTest extends TestCase {

  /**
   * Every target is a kept mode with a shipped mode and image display file.
   */
  public function testTargetsAreShippedApexModes(): void {
    $config = dirname(__DIR__, 3) . '/config/optional/';
    foreach (array_unique(PbApexPictureViewModeMapper::MAP) as $target) {
      $this->assertContains($target, PbApexPictureViewModeKeeper::VIEW_MODES, $target);
      $this->assertFileExists($config . 'core.entity_view_mode.media.' . $target . '.yml');
      $this->assertFileExists($config . 'core.entity_view_display.media.pb_media_image.' . $target . '.yml');
    }
  }

  /**
   * Every source is a media view mode a Paragraphs Bundles sub-module ships.
   */
  public function testSourcesAreShippedPbModes(): void {
    $modules = dirname(__DIR__, 4);
    $shipped = [];
    $files = array_merge(
      glob($modules . '/*/config/install/core.entity_view_mode.media.*.yml') ?: [],
      glob($modules . '/*/config/optional/core.entity_view_mode.media.*.yml') ?: [],
    );
    foreach ($files as $file) {
      if (str_starts_with($file, dirname(__DIR__, 3) . '/')) {
        continue;
      }
      $shipped[] = substr(basename($file, '.yml'), strlen('core.entity_view_mode.media.'));
    }
    $this->assertNotEmpty($shipped);
    foreach (array_keys(PbApexPictureViewModeMapper::MAP) as $source) {
      $this->assertContains($source, $shipped, $source);
    }
  }

  /**
   * Mapped modes are replaced; any other mode is left to the Pattern.
   */
  public function testMapViewMode(): void {
    $mapper = new PbApexPictureViewModeMapper();
    foreach (PbApexPictureViewModeMapper::MAP as $source => $target) {
      $this->assertSame($target, $mapper->mapViewMode($source), $source);
    }
    foreach (['pb_media_original_size', 'pb_media_original_picture', 'pb_media_parallax', 'pb_apex_wide', ''] as $mode) {
      $this->assertNull($mapper->mapViewMode($mode), $mode);
    }
  }

}
