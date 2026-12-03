<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles_apex\Unit;

use Drupal\paragraphs_bundles_apex\Picture\PbApexPictureViewModeKeeper;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\TestCase;

/**
 * The keeper claims exactly the APEX media view modes this module ships.
 *
 * The shipped config files are the source of truth; the keeper's list is
 * checked against them so a mode added or removed there cannot drift.
 *
 * Extends PHPUnit's TestCase for the reason PbApexRequirementsTest gives.
 *
 * @group paragraphs_bundles_apex
 */
#[Group('paragraphs_bundles_apex')]
final class PbApexPictureViewModeKeeperTest extends TestCase {

  /**
   * The keeper's list matches the shipped media view mode files.
   */
  public function testListMatchesShippedViewModes(): void {
    $files = glob(dirname(__DIR__, 3) . '/config/optional/core.entity_view_mode.media.*.yml') ?: [];
    $shipped = [];
    foreach ($files as $file) {
      $shipped[] = substr(basename($file, '.yml'), strlen('core.entity_view_mode.media.'));
    }
    $this->assertNotEmpty($shipped);
    $expected = PbApexPictureViewModeKeeper::VIEW_MODES;
    sort($shipped);
    sort($expected);
    $this->assertSame($shipped, $expected);
  }

  /**
   * APEX modes are kept; PB's own modes are left to the Pattern.
   */
  public function testKeepsOnlyApexModes(): void {
    $keeper = new PbApexPictureViewModeKeeper();
    foreach (PbApexPictureViewModeKeeper::VIEW_MODES as $mode) {
      $this->assertTrue($keeper->keepsViewMode($mode), $mode);
    }
    foreach (['pb_media_responsive_wide', 'pb_media_responsive_narrow', 'pb_media_card', 'default', ''] as $mode) {
      $this->assertFalse($keeper->keepsViewMode($mode), $mode);
    }
  }

}
