<?php

declare(strict_types=1);

namespace Drupal\paragraphs_bundles\Service\Picture;

/**
 * Replaces the media view mode a Pattern names with another module's mode.
 *
 * A Pattern names a Paragraphs Bundles media view mode for each picture slot.
 * A module that ships its own media view modes for the same shapes (a bridge
 * to another image system) tags a service implementing this with
 * `paragraphs_bundles.picture_view_mode_mapper`, so Paragraphs Bundles itself
 * never names those modes. The first mapper that answers wins.
 *
 * The binder uses the replacement only for a media item whose type has a
 * display in that mode; otherwise it draws the item in the Pattern's own mode,
 * and without that either it keeps the bundle display.
 */
interface PbPictureViewModeMapperInterface {

  /**
   * Returns the media view mode that replaces a Pattern's mode.
   *
   * @param string $view_mode
   *   The media view mode id the Pattern names.
   *
   * @return string|null
   *   The replacement media view mode id, or NULL to keep the Pattern's mode.
   */
  public function mapViewMode(string $view_mode): ?string;

}
