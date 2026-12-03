<?php

declare(strict_types=1);

namespace Drupal\paragraphs_bundles\Service\Picture;

/**
 * Claims media view modes a Pattern must not replace.
 *
 * The picture binder re-draws a patterned section's media in the view mode
 * its Pattern names. When the paragraph display already draws the field in a
 * mode a keeper claims, the binder leaves it as it is. A module that ships
 * such modes (a bridge to another image system) tags a service implementing
 * this with `paragraphs_bundles.picture_view_mode_keeper`, so Paragraphs
 * Bundles itself never names them.
 */
interface PbPictureViewModeKeeperInterface {

  /**
   * Tells whether a media view mode the display chose must be kept.
   *
   * @param string $view_mode
   *   The media view mode id the field formatter is set to.
   *
   * @return bool
   *   TRUE when the binder must not re-draw the field in a Pattern's mode.
   */
  public function keepsViewMode(string $view_mode): bool;

}
