<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraph_bundle_icon_list\Traits;

// cspell:ignore pbil

/**
 * Brings the icon list up in a Kernel test, or skips when it cannot be.
 *
 * The icon list needs `link_attributes`, which this project lists in
 * require-dev and only suggests to sites, so it cannot sit in a test's static
 * `$modules`: a codebase without it would fail the whole class instead of
 * skipping. This is the same reason PbOptionalBundleModulesTrait exists for the
 * Link bundle; this one is narrower because every icon list test wants exactly
 * one module and not the other optional ones.
 *
 * The using class lists the rest in `$modules` (core, paragraphs, field_group,
 * paragraphs_bundles, paragraph_bundle_icon) and installs the entity schemas
 * and their optional config in setUp() first.
 */
trait PbilKernelSetupTrait {

  /**
   * Skips the test unless the codebase has link_attributes.
   */
  protected function requireLinkAttributes(): void {
    if (!$this->container->get('extension.list.module')->exists('link_attributes')) {
      $this->markTestSkipped('The icon list needs the link_attributes module, which is not in this codebase.');
    }
  }

  /**
   * Enables the icon list the way the other Kernel tests enable a bundle.
   *
   * The enableModules() method neither runs hook_install nor imports optional config, so
   * the optional config is imported explicitly. Use
   * installIconListThroughTheInstaller() when hook_install is the subject.
   */
  protected function enableIconList(): void {
    $this->requireLinkAttributes();
    $this->enableModules(['link_attributes', 'paragraph_bundle_icon_list']);
    $this->container->get('config.installer')->installOptionalConfig();
  }

  /**
   * Installs the icon list through the module installer, hook_install included.
   *
   * Core runs hook_install before it imports the module's own optional config
   * (ModuleInstaller::install()), which is the order the install guard relies
   * on.
   */
  protected function installIconListThroughTheInstaller(): void {
    $this->requireLinkAttributes();
    $this->enableModules(['link_attributes']);
    $this->container->get('module_installer')->install(['paragraph_bundle_icon_list']);
    // The installer rebuilds the container; read the current one from here on.
    $this->container = \Drupal::getContainer();
  }

  /**
   * Installs the entity schemas the icon list's fields need.
   */
  protected function installIconListSchemas(): void {
    $this->installEntitySchema('user');
    $this->installEntitySchema('node');
    $this->installEntitySchema('paragraph');
    // Paragraph types ship a default icon, which is a file entity.
    $this->installEntitySchema('file');
    $this->installSchema('file', ['file_usage']);
    $this->installEntitySchema('block_content');
    $this->installEntitySchema('media');
    $this->installConfig(['system']);
  }

}
