<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Unit;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Yaml\Yaml;

/**
 * The demo recipe imports the displays of every bundle it imports.
 *
 * Core installs the modules of a recipe while configuration is syncing, and
 * optional configuration is skipped during a sync. A display the recipe does
 * not list is therefore missing on the site: without the view display the demo
 * page renders empty, and without the form display it cannot be edited.
 *
 * @see \Drupal\Core\Recipe\RecipeRunner::installModules()
 * @see \Drupal\Core\Config\ConfigInstaller::installDefaultConfig()
 */
#[Group('paragraphs_bundles')]
final class PbDemoRecipeFormDisplayTest extends TestCase {

  /**
   * The bundle config prefixes, mapped to the entity type they belong to.
   */
  private const array BUNDLE_PREFIXES = [
    'node.type.' => 'node',
    'paragraphs.paragraphs_type.' => 'paragraph',
  ];

  /**
   * The display kinds an imported bundle needs.
   *
   * @return array<string, array{string}>
   *   The config prefix of the display.
   */
  public static function displayProvider(): array {
    return [
      'view display' => ['core.entity_view_display'],
      'form display' => ['core.entity_form_display'],
    ];
  }

  /**
   * Every default display shipped for an imported bundle is imported too.
   */
  #[DataProvider('displayProvider')]
  public function testImportedBundlesHaveTheirDisplay(string $displayPrefix): void {
    $root = dirname(__DIR__, 3);
    $recipe = Yaml::parseFile($root . '/recipes/paragraphs_bundles_demo/recipe.yml');

    $bundles = 0;
    $missing = [];
    foreach ($recipe['config']['import'] as $module => $names) {
      $directory = $module === 'paragraphs_bundles' ? $root : $root . '/modules/' . $module;
      $shipped = array_map(
        static fn (string $file): string => basename($file, '.yml'),
        glob($directory . '/config/{install,optional}/*.yml', GLOB_BRACE) ?: [],
      );
      // An asterisk imports everything the module ships.
      $imported = $names === '*' ? $shipped : (array) $names;

      foreach ($imported as $name) {
        foreach (self::BUNDLE_PREFIXES as $prefix => $entityType) {
          if (!str_starts_with($name, $prefix)) {
            continue;
          }
          $bundles++;
          $display = "$displayPrefix.$entityType." . substr($name, strlen($prefix)) . '.default';
          $this->assertContains($display, $shipped, "$module ships $display.");
          if (!in_array($display, $imported, TRUE)) {
            $missing[] = $display;
          }
        }
      }
    }

    $this->assertGreaterThan(0, $bundles, 'The recipe imports bundles.');
    $this->assertSame([], $missing, "The demo recipe imports the $displayPrefix of each of its $bundles bundles.");
  }

  /**
   * Nothing the recipe imports depends on config it does not import.
   *
   * Core creates imported config without checking its dependencies first, so a
   * display would be saved on a site that lacks its fields or its view mode.
   */
  public function testImportedConfigHasItsDependencies(): void {
    $root = dirname(__DIR__, 3);
    $recipe = Yaml::parseFile($root . '/recipes/paragraphs_bundles_demo/recipe.yml');

    $imported = [];
    $required = [];
    foreach ($recipe['config']['import'] as $module => $names) {
      $directory = $module === 'paragraphs_bundles' ? $root : $root . '/modules/' . $module;
      if (!is_dir($directory)) {
        // A core module: the names listed are what the recipe takes from it.
        $imported = array_merge($imported, (array) $names);
        continue;
      }
      foreach (glob($directory . '/config/{install,optional}/*.yml', GLOB_BRACE) ?: [] as $file) {
        $name = basename($file, '.yml');
        if ($names !== '*' && !in_array($name, (array) $names, TRUE)) {
          continue;
        }
        $imported[] = $name;
        $dependencies = Yaml::parseFile($file)['dependencies'] ?? [];
        foreach ([...$dependencies['config'] ?? [], ...$dependencies['enforced']['config'] ?? []] as $dependency) {
          $required[$dependency] = $name;
        }
      }
    }

    $this->assertNotSame([], $required, 'The imported config has dependencies.');
    $this->assertSame([], array_diff_key($required, array_flip($imported)), 'Missing config, with one item that needs it.');
  }

}
