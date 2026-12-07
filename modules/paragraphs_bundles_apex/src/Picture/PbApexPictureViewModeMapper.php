<?php

declare(strict_types=1);

namespace Drupal\paragraphs_bundles_apex\Picture;

use Drupal\paragraphs_bundles\Service\Picture\PbPictureViewModeMapperInterface;

/**
 * Draws a Pattern's PB media view mode in the APEX mode of the same shape.
 *
 * Every target is one of this module's shipped modes and every source a mode a
 * Paragraphs Bundles sub-module ships, enforced by
 * PbApexPictureViewModeMapperTest. Modes not listed (original size, parallax)
 * keep the PB mode.
 */
final class PbApexPictureViewModeMapper implements PbPictureViewModeMapperInterface {

  /**
   * PB media view mode to APEX media view mode.
   */
  public const array MAP = [
    'pb_media_responsive_narrow' => 'pb_apex_narrow',
    'pb_media_responsive_wide' => 'pb_apex_wide',
    'pb_media_card' => 'pb_apex_card',
    'pb_image_grid' => 'pb_apex_card',
  ];

  /**
   * {@inheritdoc}
   */
  public function mapViewMode(string $view_mode): ?string {
    return self::MAP[$view_mode] ?? NULL;
  }

}
