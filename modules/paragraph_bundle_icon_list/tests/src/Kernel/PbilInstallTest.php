<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraph_bundle_icon_list\Kernel;

// cspell:ignore pbil

use Drupal\field\Entity\FieldStorageConfig;
use Drupal\KernelTests\KernelTestBase;
use Drupal\Tests\paragraph_bundle_icon_list\Traits\PbilKernelSetupTrait;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * The icon list install guard.
 *
 * Covers paragraph_bundle_icon_list.install: hook_install() skips on a config
 * sync and otherwise restores a reused field storage another PB module owns.
 *
 * The module goes in through the module installer, not enableModules(), because
 * enableModules() never runs hook_install().
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbilInstallTest extends KernelTestBase {

  use PbilKernelSetupTrait;

  /**
   * {@inheritdoc}
   *
   * @var list<string>
   */
  protected static $modules = [
    'system',
    'user',
    'field',
    'text',
    'filter',
    'file',
    'image',
    'link',
    'options',
    'views',
    'media',
    'media_library',
    'block',
    'block_content',
    'menu_ui',
    'node',
    'entity_reference_revisions',
    'paragraphs',
    'field_group',
    'paragraphs_bundles',
    'paragraph_bundle_image',
    'paragraph_bundle_icon',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installIconListSchemas();
    // The reused storages come from the parent and from paragraph_bundle_icon.
    $this->container->get('config.installer')->installOptionalConfig();
  }

  /**
   * Deletes a paragraph field storage, asserting it was there to delete.
   */
  private function deleteStorage(string $field_name): void {
    $storage = FieldStorageConfig::loadByName('paragraph', $field_name);
    $this->assertNotNull($storage, "Precondition: $field_name storage exists before the test removes it.");
    $storage->delete();
    $this->assertNull(FieldStorageConfig::loadByName('paragraph', $field_name), "$field_name storage is gone.");
  }

  /**
   * Installing the module brings back a reused storage from the parent module.
   *
   * The storage pb_content_link is shipped by paragraphs_bundles and reused by
   * the list item; pb_content_gms_icon_name is shipped by paragraph_bundle_icon. Both
   * are removed first, as on a site that deleted the icon fields. Optional
   * config skips a field whose storage is missing without a message, so the
   * field instances only appear if hook_install() restored the storages.
   */
  public function testInstallRestoresMissingReusedStorages(): void {
    $this->requireLinkAttributes();
    $this->deleteStorage('pb_content_link');
    $this->deleteStorage('pb_content_gms_icon_name');

    $this->installIconListThroughTheInstaller();

    foreach (['pb_content_link', 'pb_content_gms_icon_name'] as $field_name) {
      $this->assertNotNull(
        FieldStorageConfig::loadByName('paragraph', $field_name),
        "hook_install restored the $field_name storage.",
      );
    }
    $field_config = $this->container->get('entity_type.manager')->getStorage('field_config');
    foreach (['pb_content_link', 'pb_content_gms_icon_name'] as $field_name) {
      $this->assertNotNull(
        $field_config->load('paragraph.icon_list_item_bundle.' . $field_name),
        "The list item's $field_name field installed in the same request.",
      );
    }
  }

  /**
   * An existing storage is left alone, and a config sync restores nothing.
   */
  public function testInstallLeavesExistingStoragesAndSkipsOnSync(): void {
    $this->installIconListThroughTheInstaller();
    \Drupal::moduleHandler()->loadInclude('paragraph_bundle_icon_list', 'install');

    // Nothing missing: a second run changes nothing.
    $uuid = FieldStorageConfig::loadByName('paragraph', 'pb_content_link')->uuid();
    paragraph_bundle_icon_list_install(FALSE);
    $this->assertSame(
      $uuid,
      FieldStorageConfig::loadByName('paragraph', 'pb_content_link')->uuid(),
      'An existing storage is not replaced.',
    );

    // Missing during a sync: the import brings it, so the hook does nothing.
    $this->deleteStorage('pb_content_link');
    paragraph_bundle_icon_list_install(TRUE);
    $this->assertNull(
      FieldStorageConfig::loadByName('paragraph', 'pb_content_link'),
      'hook_install does not restore a storage while syncing.',
    );

    // The same state outside a sync: restored.
    paragraph_bundle_icon_list_install(FALSE);
    $this->assertNotNull(
      FieldStorageConfig::loadByName('paragraph', 'pb_content_link'),
      'hook_install restores the storage outside a sync.',
    );
  }

  /**
   * The reused storage list is read from the shipped fields, not hard-coded.
   */
  public function testReusedStorageNamesExcludeOwnStorages(): void {
    $this->installIconListThroughTheInstaller();
    \Drupal::moduleHandler()->loadInclude('paragraph_bundle_icon_list', 'install');
    $names = paragraph_bundle_icon_list_reused_storage_names();

    $this->assertContains('field.storage.paragraph.pb_content_link', $names);
    $this->assertContains('field.storage.paragraph.pb_content_gms_icon_name', $names);
    $own_fields = [
      'pb_display_icon_list_size',
      'pb_display_icon_list_gap',
      'pb_icon_list_body',
      'pb_content_icon_list_address',
    ];
    foreach ($own_fields as $own) {
      $this->assertNotContains('field.storage.paragraph.' . $own, $names, "$own is this module's own storage.");
    }
  }

}
