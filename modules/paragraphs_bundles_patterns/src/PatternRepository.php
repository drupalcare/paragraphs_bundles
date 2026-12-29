<?php

declare(strict_types=1);

namespace Drupal\paragraphs_bundles_patterns;

use Drupal\Component\Serialization\Yaml;
use Drupal\Core\Cache\CacheBackendInterface;
use Drupal\Core\Extension\ModuleExtensionList;
use Drupal\Core\Extension\ModuleHandlerInterface;

/**
 * Reads the Patterns in `patterns/<paragraph type>/<name>/pattern.yml`.
 *
 * A definition holds:
 * - label: the name shown in the list.
 * - description: one sentence shown on the picker's card.
 * - needs: what the editor is told after inserting it.
 * - settings: field values written to the section when it is inserted.
 * - pictures: per picture slot (`<paragraph type>.<media field>`), the image
 *   style, whether it is responsive, and the media view mode that draws it.
 * - libraries: the libraries the Pattern's script uses, so they load before
 *   it: a shared one (`paragraphs_bundles/widget`) or a bundle's own
 *   (`paragraph_bundle_accordion/paragraph-bundle-accordion`). An id outside
 *   LIBRARY_PATTERN is dropped; see dependencies() for the install check.
 *
 * The sample words and pictures are in data/samples.json, keyed bundle.name.
 *
 * @phpstan-type PatternDefinition array{id: string, bundle: string, label: string, description: string, needs: list<string>, settings: array<mixed>, pictures: array<string, array{style: string, responsive: bool, view_mode: string}>, sample: array<mixed>, library: string, class: string, weight: int, css: list<string>, js: list<string>, libraries: list<string>}
 */
final class PatternRepository {

  private const CID = 'paragraphs_bundles_patterns:definitions';

  /**
   * The library ids a pattern.yml `libraries:` entry may name.
   *
   * The parent's shared front-end libraries, or one bundle module's own
   * `paragraph-bundle-*` library. An id ending in `-admin` is an editing-screen
   * library and is never loaded on the front end. The end anchor is `\z`, so a
   * trailing newline does not pass. Anything else is dropped, never passed on.
   */
  public const LIBRARY_PATTERN = '#^(?:paragraphs_bundles/(?:widget|motion|collapse|focus|keyboard|autoplay|swipe)|paragraph_bundle_[a-z0-9_]+/paragraph-bundle-[a-z0-9-]+(?<!-admin))\z#';

  /**
   * Definitions by paragraph type and Pattern name, memoized for the request.
   *
   * @var array<string, array<string, PatternDefinition>>|null
   */
  private ?array $definitions = NULL;

  public function __construct(
    private readonly ModuleExtensionList $moduleExtensionList,
    private readonly CacheBackendInterface $cache,
    private readonly ModuleHandlerInterface $moduleHandler,
  ) {}

  /**
   * Returns every Pattern.
   *
   * @return array<string, array<string, PatternDefinition>>
   *   Definitions keyed by paragraph type, then Pattern name.
   */
  public function all(): array {
    if ($this->definitions !== NULL) {
      return $this->definitions;
    }
    $cached = $this->cache->get(self::CID);
    if ($cached !== FALSE && is_array($cached->data)) {
      // Only discover() writes this entry.
      /** @var array<string, array<string, PatternDefinition>> $data */
      $data = $cached->data;
      return $this->definitions = $data;
    }
    $this->definitions = $this->discover();
    $this->cache->set(self::CID, $this->definitions);
    return $this->definitions;
  }

  /**
   * Returns the Patterns of one paragraph type.
   *
   * @param string $bundle
   *   The paragraph type.
   *
   * @return array<string, PatternDefinition>
   *   Definitions keyed by Pattern name.
   */
  public function forBundle(string $bundle): array {
    return $this->all()[$bundle] ?? [];
  }

  /**
   * Returns one Pattern, or NULL when it no longer exists.
   *
   * @param string $bundle
   *   The paragraph type.
   * @param string $name
   *   The Pattern name.
   *
   * @return PatternDefinition|null
   *   The definition.
   */
  public function get(string $bundle, string $name): ?array {
    return $this->all()[$bundle][$name] ?? NULL;
  }

  /**
   * Returns the Pattern a class names on a paragraph type.
   *
   * @param string $bundle
   *   The paragraph type.
   * @param string $class
   *   A CSS class.
   *
   * @return PatternDefinition|null
   *   The definition, or NULL when the class names none.
   */
  public function byClass(string $bundle, string $class): ?array {
    foreach ($this->forBundle($bundle) as $pattern) {
      if ($pattern['class'] === $class) {
        return $pattern;
      }
    }
    return NULL;
  }

  /**
   * Returns the declared libraries of a Pattern whose module is installed.
   *
   * Checked here, on every call, and not in discover(): the definitions are
   * cached, and installing a module does not clear that cache (ModuleInstaller
   * clears library info and plugin definitions, not this entry), so a check
   * stored with them would keep a bundle's library out after the bundle is
   * installed. A shared `paragraphs_bundles/*` id always stays: this module
   * depends on paragraphs_bundles.
   *
   * @param PatternDefinition $pattern
   *   The definition.
   *
   * @return list<string>
   *   Library ids, in declared order.
   */
  public function dependencies(array $pattern): array {
    return array_values(array_filter($pattern['libraries'], fn (string $library): bool => $this->moduleHandler->moduleExists(strstr($library, '/', TRUE) ?: '')));
  }

  /**
   * Returns the names of the paragraph types the samples use.
   *
   * @return array<string, array{label: string, module: string, module_label: string}>
   *   Names keyed by paragraph type. Read from a file, because a type's module
   *   may not be installed.
   */
  public function bundleInfo(): array {
    $root = $this->moduleExtensionList->getPath('paragraphs_bundles_patterns');
    /** @var array<string, array{label: string, module: string, module_label: string}> $info */
    $info = $this->readJson($root . '/data/bundles.json');
    return $info;
  }

  /**
   * Reads a JSON file of this module.
   *
   * @param string $path
   *   The path.
   *
   * @return array<mixed>
   *   The decoded data; empty when the file cannot be read.
   */
  private function readJson(string $path): array {
    $raw = file_get_contents($path);
    $data = $raw === FALSE ? NULL : json_decode($raw, TRUE);
    return is_array($data) ? $data : [];
  }

  /**
   * Finds the Pattern definitions on disk.
   *
   * @return array<string, array<string, PatternDefinition>>
   *   Definitions keyed by paragraph type, then Pattern name.
   */
  private function discover(): array {
    $root = $this->moduleExtensionList->getPath('paragraphs_bundles_patterns');
    $samples = $this->readJson($root . '/data/samples.json');
    $found = [];
    foreach (glob($root . '/patterns/*/*/pattern.yml') ?: [] as $file) {
      $directory = dirname($file);
      $name = basename($directory);
      $bundle = basename(dirname($directory));
      $raw = file_get_contents($file);
      $data = $raw === FALSE ? NULL : Yaml::decode($raw);
      if (!is_array($data) || !is_string($data['label'] ?? NULL)) {
        continue;
      }
      $relative = 'patterns/' . $bundle . '/' . $name . '/';
      $found[$bundle][$name] = [
        'id' => $name,
        'bundle' => $bundle,
        'label' => $data['label'],
        'description' => is_string($data['description'] ?? NULL) ? $data['description'] : '',
        'needs' => array_values(array_filter((array) ($data['needs'] ?? []), 'is_string')),
        'settings' => is_array($data['settings'] ?? NULL) ? $data['settings'] : [],
        'pictures' => $this->pictures($data['pictures'] ?? NULL),
        'sample' => is_array($samples[$bundle . '.' . $name] ?? NULL) ? $samples[$bundle . '.' . $name] : [],
        'library' => 'paragraphs_bundles_patterns/pattern.' . $bundle . '.' . $name,
        'class' => 'pb-pattern--' . str_replace('_', '-', preg_replace('/_bundle$/', '', $bundle) . '-' . $name),
        'weight' => is_int($data['weight'] ?? NULL) ? $data['weight'] : 0,
        'css' => $this->assets($directory, $relative, 'css'),
        'js' => $this->assets($directory, $relative, 'js'),
        'libraries' => $this->libraries($data['libraries'] ?? NULL),
      ];
    }
    foreach ($found as &$patterns) {
      uasort($patterns, static function (array $a, array $b): int {
        return [$a['weight'], $a['label']] <=> [$b['weight'], $b['label']];
      });
    }
    return $found;
  }

  /**
   * Reads a Pattern's `pictures` map, keeping only complete slots.
   *
   * @param mixed $raw
   *   The `pictures` value of the pattern file.
   *
   * @return array<string, array{style: string, responsive: bool, view_mode: string}>
   *   Slots keyed `<paragraph type>.<picture field>`.
   */
  private function pictures(mixed $raw): array {
    $pictures = [];
    foreach (is_array($raw) ? $raw : [] as $slot => $picture) {
      if (!is_string($slot) || !preg_match('/^[a-z0-9_]+\.[a-z0-9_]+$/', $slot) || !is_array($picture)) {
        continue;
      }
      if (!is_string($picture['style'] ?? NULL) || !is_bool($picture['responsive'] ?? NULL)) {
        continue;
      }
      // An `image` field no formatter draws names only its style; its
      // view_mode is ''. The check script requires view_mode on media slots.
      $viewMode = $picture['view_mode'] ?? '';
      if (!is_string($viewMode)) {
        continue;
      }
      $pictures[$slot] = [
        'style' => $picture['style'],
        'responsive' => $picture['responsive'],
        'view_mode' => $viewMode,
      ];
    }
    return $pictures;
  }

  /**
   * Reads a Pattern's `libraries` list, keeping only allowed ids.
   *
   * @param mixed $raw
   *   The `libraries` value of the pattern file.
   *
   * @return list<string>
   *   Unique library ids matching LIBRARY_PATTERN, in declared order.
   */
  private function libraries(mixed $raw): array {
    $libraries = array_filter(is_array($raw) ? $raw : [], static fn (mixed $library): bool => is_string($library) && preg_match(self::LIBRARY_PATTERN, $library) === 1);
    return array_values(array_unique($libraries));
  }

  /**
   * Lists a Pattern's asset files of one type.
   *
   * @param string $directory
   *   The Pattern's directory.
   * @param string $relative
   *   The directory relative to the module.
   * @param string $extension
   *   The file extension.
   *
   * @return list<string>
   *   Paths relative to the module.
   */
  private function assets(string $directory, string $relative, string $extension): array {
    $files = glob($directory . '/*.' . $extension) ?: [];
    return array_map(static fn (string $path): string => $relative . basename($path), $files);
  }

}
