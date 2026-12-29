<?php

/**
 * @file
 * Post-update functions for paragraph_bundle_hero.
 */

declare(strict_types=1);

use Drupal\Core\Entity\Display\EntityDisplayInterface;
use Drupal\field\Entity\FieldConfig;
use Drupal\field\Entity\FieldStorageConfig;

/**
 * Adds the SVG artwork field from the theme's pb-svg-icons folder.
 */
function paragraph_bundle_hero_post_update_svg_field(): string {
  // Existing sites get what new installs get from config/optional: the field
  // storage and field, the SVG picker right after the picture field in its tab,
  // and no view component (the template prints the SVG). Guarded steps, so a
  // second run changes nothing.
  \Drupal::moduleHandler()->loadInclude('paragraphs_bundles', 'install');
  $done = [];
  $done[] = paragraphs_bundles_svg_field_install('paragraph_bundle_hero', 'hero_bundle', 'pb_content_svg_hero', 'pb_content_image');
  return implode(' ', $done);
}

/**
 * Adds the "Button link" field to the hero.
 */
function paragraph_bundle_hero_post_update_button_link(): string {
  // Existing sites get what new installs get from config/optional: the shared
  // pb_content_link storage (owned by paragraphs_bundles), the hero field, the
  // widget at the end of the Content tab, and the link component the template
  // reads. Every step is guarded, so a second run changes nothing, and a site
  // that already placed the widget or component keeps its own settings.
  $bundle = 'hero_bundle';
  $field = 'pb_content_link';
  $em = \Drupal::entityTypeManager();
  if ($em->getStorage('paragraphs_type')->load($bundle) === NULL) {
    return (string) t('No hero paragraph type; nothing to do.');
  }

  \Drupal::moduleHandler()->loadInclude('paragraphs_bundles', 'install');
  $changed = FALSE;

  if ($em->getStorage('field_storage_config')->load('paragraph.' . $field) === NULL) {
    paragraphs_bundles_import_optional_config_if_missing('paragraphs_bundles', 'field.storage.paragraph.' . $field);
    // The helper is void and can return without importing; count the change
    // only when the storage now exists.
    $changed = FieldStorageConfig::loadByName('paragraph', $field) !== NULL;
  }
  if ($em->getStorage('field_config')->load('paragraph.' . $bundle . '.' . $field) === NULL) {
    paragraphs_bundles_import_optional_config_if_missing('paragraph_bundle_hero', 'field.field.paragraph.' . $bundle . '.' . $field);
    $changed = FieldConfig::loadByName('paragraph', $bundle, $field) !== NULL || $changed;
  }

  // Form: after Kicker, appended to the Content tab (never inserted before
  // title, tag or alignment).
  $form = $em->getStorage('entity_form_display')->load('paragraph.' . $bundle . '.default');
  if ($form instanceof EntityDisplayInterface && $form->getComponent($field) === NULL) {
    $form->setComponent($field, [
      'type' => 'link_default',
      'weight' => 9,
      'region' => 'content',
      'settings' => [
        'placeholder_url' => '',
        'placeholder_title' => '',
      ],
      'third_party_settings' => [],
    ]);
    $group = $form->getThirdPartySetting('field_group', 'group_pb_tab_content');
    $children = is_array($group) ? ($group['children'] ?? []) : NULL;
    if (is_array($group) && is_array($children) && !in_array($field, $children, TRUE)) {
      $children[] = $field;
      $group['children'] = $children;
      $form->setThirdPartySetting('field_group', 'group_pb_tab_content', $group);
    }
    $form->save();
    $changed = TRUE;
  }

  // View: the template reads the formatted link's URL; the field itself is
  // never printed on its own.
  $view = $em->getStorage('entity_view_display')->load('paragraph.' . $bundle . '.default');
  if ($view instanceof EntityDisplayInterface && $view->getComponent($field) === NULL) {
    $view->setComponent($field, [
      'type' => 'link',
      'label' => 'hidden',
      'settings' => [
        'trim_length' => NULL,
        'url_only' => FALSE,
        'url_plain' => FALSE,
        'rel' => '0',
        'target' => '0',
      ],
      'third_party_settings' => [],
      'weight' => 19,
      'region' => 'content',
    ])->save();
    $changed = TRUE;
  }

  // The Image Link help text now says the button replaces it. A site that
  // changed the text itself keeps its own.
  $adopted = paragraphs_bundles_pb_adopt_shipped_property(
    'field.field.paragraph.' . $bundle . '.pb_content_image_link',
    'description',
    'Add a link to make the image clickable.',
  );
  if ($adopted === 'updated') {
    $changed = TRUE;
  }

  return $changed
    ? (string) t('Hero: "Button link" field added.')
    : (string) t('Hero: "Button link" field already present; nothing to do.');
}
