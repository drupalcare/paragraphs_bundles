<?php

declare(strict_types=1);

namespace Drupal\paragraph_bundle_icon_list\Hook;

// cspell:ignore pbil

use Drupal\Core\Hook\Attribute\Hook;

/**
 * Theme hook: icon list and icon list item templates.
 */
final class PbilThemeHook {

  /**
   * Implements hook_theme().
   *
   * The body field template name is the last suggestion core builds for a
   * field: field__{entity_type}__{field_name}__{bundle}
   * (SystemThemeHooks::themeSuggestionsField). It wins over PB's generic
   * field__entity_reference_revisions, so the list markup stays even when a
   * theme overrides that one.
   *
   * @return array<string, array<string, mixed>>
   *   Theme hook definitions.
   */
  #[Hook('theme')]
  public function theme(): array {
    return [
      'paragraph__icon_list_bundle' => [
        'base hook' => 'paragraph',
      ],
      'paragraph__icon_list_item_bundle' => [
        'base hook' => 'paragraph',
      ],
      'field__paragraph__pb_icon_list_body__icon_list_bundle' => [
        'base hook' => 'field',
      ],
    ];
  }

}
