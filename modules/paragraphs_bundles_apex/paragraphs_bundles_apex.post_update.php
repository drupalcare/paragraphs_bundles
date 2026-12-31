<?php

/**
 * @file
 * Post update functions for Paragraphs Bundles APEX.
 */

declare(strict_types=1);

/**
 * Adds the APEX Screenshot media view mode, which never crops a picture.
 */
function paragraphs_bundles_apex_post_update_screenshot_view_mode(): string {
  // The backfill lives in the .install file.
  \Drupal::moduleHandler()->loadInclude('paragraphs_bundles_apex', 'install');
  // The idempotent backfill creates only what is missing, so a site that
  // changed one of the other view modes keeps its choice. The display declares
  // APEX's apex_shot mode as a dependency, so it is skipped until that mode
  // exists. APEX 1.0.1 adds it in its own post-update, which runs first when
  // both are updated together.
  $created = paragraphs_bundles_apex_ensure_displays();
  return $created === []
    ? (string) t('Nothing was missing.')
    : (string) t('Added @names.', ['@names' => implode(', ', $created)]);
}
