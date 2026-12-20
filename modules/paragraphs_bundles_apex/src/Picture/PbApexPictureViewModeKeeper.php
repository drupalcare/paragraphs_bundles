<?php

declare(strict_types=1);

namespace Drupal\paragraphs_bundles_apex\Picture;

use Drupal\paragraphs_bundles\Service\Picture\PbPictureViewModeKeeperInterface;

/**
 * Keeps the APEX media view modes a site chose against a Pattern's PB mode.
 *
 * A site that sets a paragraph field to an APEX mode chose layout-aware
 * sizing on purpose; the picture binder would otherwise re-draw that field
 * in the PB responsive mode its Pattern names. The list matches the view
 * modes this module ships in config/optional, enforced by
 * PbApexPictureViewModeKeeperTest.
 */
final class PbApexPictureViewModeKeeper implements PbPictureViewModeKeeperInterface {

  /**
   * The media view modes this module ships.
   */
  public const array VIEW_MODES = ['pb_apex_wide', 'pb_apex_narrow', 'pb_apex_card', 'pb_apex_shot'];

  /**
   * {@inheritdoc}
   */
  public function keepsViewMode(string $view_mode): bool {
    return in_array($view_mode, self::VIEW_MODES, TRUE);
  }

}
