<?php

/**
 * @file
 * Post-update functions for paragraph_bundle_grid.
 */

declare(strict_types=1);

/**
 * Corrects the help text of the grid's Available Breakpoints field.
 */
function paragraph_bundle_grid_post_update_breakpoints_help(): string {
  // The old text promised 3 columns for odd counts, which the stylesheets never
  // did. A site that changed the text itself keeps its own.
  \Drupal::moduleHandler()->loadInclude('paragraphs_bundles', 'install');
  return paragraphs_bundles_pb_adopt_shipped_properties([
    'field.field.paragraph.grid_bundle.pb_display_grid_breakpoints' => 'Use them to adjust the grid layout for a particular screen or device size. Dynamically adjusts the grid layout for screens larger than 36rem, even column counts (4, 6, 8, 10, 12) display as 2 columns, and odd column counts (3, 5, 7, 9, 11) display as 3 columns.',
  ], 'description');
}
