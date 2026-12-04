<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Unit;

use Drupal\Component\Serialization\Yaml;
use Drupal\Tests\paragraphs_bundles\Traits\ModuleFilesTrait;
use Drupal\paragraphs_bundles_patterns\PatternRepository;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use PHPUnit\Framework\TestCase;

/**
 * Shared front-end concerns live once, in the parent's seven base libraries.
 *
 * WHY THIS EXISTS. Widget lifecycle, debounce, reduced motion, collapse, focus
 * trapping, roving keys, autoplay and touch swipe were each written again in
 * many front-end scripts, and the copies drifted: the accordion's slide timer
 * race was one of them, and two carousel debounce copies differed in their
 * detach guard. The parent now owns each concern in js/pb-widget.js,
 * js/pb-motion.js, js/pb-collapse.js, js/pb-focus.js, js/pb-keyboard.js,
 * js/pb-autoplay.js and js/pb-swipe.js.
 *
 * The rule is a ratchet. Every front-end *.js file under js/ and modules/,
 * except the base files and the admin scripts, is scanned for each concern. A
 * hit that is not on the allowlist is red (a new copy); an allowlist entry that
 * no longer hits is red too (remove it), so the list only shrinks. It is
 * empty and must stay empty.
 *
 * A script that uses a Drupal.paragraphsBundles helper must also depend on
 * that helper's library, or the helper may load after it; the base files are
 * held to the same rule among themselves. A Pattern script declares it in its
 * folder's pattern.yml `libraries:` instead. Every id there must match
 * PatternRepository::LIBRARY_PATTERN (which drops any other), name a library
 * that exists, never an admin one, and be used by the script, so the list
 * never carries a dependency nobody needs. The shared library list itself is
 * kept in three places (paragraphs_bundles.libraries.yml, LIBRARY_PATTERN and
 * HELPERS below) and one test holds them equal.
 *
 * Admin and front end are separate worlds: the base libraries are front-end
 * only. Admin scripts are listed in ADMIN_FILES, left out of the ratchet, and
 * held to the opposite rule: no admin script uses Drupal.paragraphsBundles, no
 * admin library depends on a front library, and no front library depends on
 * an admin one.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
class PbSharedJsContractTest extends TestCase {

  use ModuleFilesTrait;

  /**
   * What counts as a local copy of each concern, as a PCRE pattern.
   *
   * @var array<string, string>
   */
  private const array CONCERNS = [
    // The widget lifecycle: attachWidgets() owns the per-root controller.
    'lifecycle' => '/\bnew AbortController\b/',
    // A debounce of its own: Drupal.paragraphsBundles.debounce() owns it, and
    // drops a pending call once the widget's signal is aborted.
    'debounce' => '/\b(?:const|let|var|function)\s+debounce\b/',
    'motion' => '/prefers-reduced-motion/',
    'collapse' => '/\b(?:const|let|var|function)\s+(?:forceReflow|slideUp|slideDown)\b/',
    'focus' => '/\bFOCUSABLE_SELECTOR\s*=|\bconst\s+trapFocus\b|\bconst\s+updateTabindex\b/',
    'keyboard' => '/\bcase\s+[\'"](?:ArrowLeft|ArrowRight|ArrowUp|ArrowDown|Home|End)[\'"]|\bkey\s*===?\s*[\'"](?:ArrowLeft|ArrowRight|ArrowUp|ArrowDown|Home|End)[\'"]/',
    // A rotation timer of its own: autoplay.create() owns the interval.
    'autoplay' => '/\bsetInterval\s*\(/',
    // A touch swipe of its own: swipe() owns the gesture. A capture listener
    // registered through a variable (`addEventListener(type, ...)`) is not one.
    'swipe' => '/\baddEventListener\(\s*[\'"]touchstart[\'"]/',
  ];

  /**
   * Each Drupal.paragraphsBundles member, keyed to its library id.
   *
   * Must equal what the base files export: see testSharedLibraryListAgrees().
   *
   * @var array<string, string>
   */
  private const array HELPERS = [
    'attachWidgets' => 'paragraphs_bundles/widget',
    'debounce' => 'paragraphs_bundles/widget',
    'cssUrl' => 'paragraphs_bundles/widget',
    'motion' => 'paragraphs_bundles/motion',
    'collapse' => 'paragraphs_bundles/collapse',
    'focus' => 'paragraphs_bundles/focus',
    'keyboard' => 'paragraphs_bundles/keyboard',
    'autoplay' => 'paragraphs_bundles/autoplay',
    'swipe' => 'paragraphs_bundles/swipe',
  ];

  /**
   * The parent library id of each base file, relative to the module root.
   *
   * @var array<string, string>
   */
  private const array BASE_FILES = [
    'js/pb-widget.js' => 'widget',
    'js/pb-motion.js' => 'motion',
    'js/pb-collapse.js' => 'collapse',
    'js/pb-focus.js' => 'focus',
    'js/pb-keyboard.js' => 'keyboard',
    'js/pb-autoplay.js' => 'autoplay',
    'js/pb-swipe.js' => 'swipe',
  ];

  /**
   * The admin scripts, relative to the module root.
   *
   * Admin JS is its own track, never mixed with the front end. Add a new admin
   * script here in the same change that adds it; never list a front-end script.
   *
   * @var list<string>
   */
  private const array ADMIN_FILES = [
    'js/paragraphs-bundles-color-picker.js',
    'js/paragraphs-bundles-opacity-range.js',
    'js/paragraphs-bundles-paragraphs-list.js',
    'js/pb-svg-picker.js',
    'modules/paragraph_bundle_alert/js/paragraph-bundle-alert-admin.js',
    'modules/paragraph_bundle_node_reference/js/pb-conditional-field.js',
    'modules/paragraphs_bundles_ai/js/pb-ai-sections.js',
    'modules/paragraphs_bundles_patterns/js/pb-patterns-insert.js',
  ];

  /**
   * Files that still hold their own copy of a concern, by file.
   *
   * Empty since 2026-12-03: every front-end copy now uses the shared
   * libraries. Never add to this list: a new copy is the defect this test is
   * for.
   *
   * @var array<string, list<string>>
   */
  private const array ALLOWLIST = [];

  /**
   * The Pattern folders, relative to the module root.
   *
   * One folder per paragraph type, then one per Pattern holding pattern.yml:
   * the layout PatternRepository::discover() reads. Test fixtures elsewhere
   * are not Patterns and are left out.
   */
  private const string PATTERNS_DIR = 'modules/paragraphs_bundles_patterns/patterns';

  /**
   * The known positive control, as an in-test fixture.
   *
   * An excerpt of a Pattern script as it was before it moved to the shared
   * lifecycle. With no copy left in the module, it proves the scan still
   * finds one, on the right line.
   */
  private const array CONTROL = [
    'source' => "    };\n\n    const controller = new AbortController();\n    details.addEventListener('toggle', update, { signal: controller.signal });\n",
    'concern' => 'lifecycle',
    'line' => 3,
  ];

  /**
   * Returns the module root.
   */
  private function root(): string {
    return dirname(__DIR__, 3);
  }

  /**
   * Returns every front-end *.js file under js/ and modules/.
   *
   * The base files (they define the helpers) and the admin scripts (their own
   * track) are left out.
   *
   * @return array<string, string>
   *   File contents keyed by path from the module root, sorted by path.
   */
  private function frontScripts(): array {
    $root = $this->root();
    $skip = array_merge(array_keys(self::BASE_FILES), self::ADMIN_FILES);
    $scripts = [];
    foreach ($this->moduleFiles($root) as $file) {
      $relative = substr($file->getPathname(), strlen($root) + 1);
      if (!$file->isFile() || !str_ends_with($relative, '.js') || in_array($relative, $skip, TRUE)) {
        continue;
      }
      if (str_starts_with($relative, 'js/') || str_starts_with($relative, 'modules/')) {
        $scripts[$relative] = (string) file_get_contents($file->getPathname());
      }
    }
    ksort($scripts);
    return $scripts;
  }

  /**
   * Returns the line numbers where each concern hits in a source.
   *
   * @return array<string, list<int>>
   *   Line numbers keyed by concern; concerns with no hit are left out.
   */
  private function hits(string $source): array {
    $hits = [];
    foreach (self::CONCERNS as $concern => $pattern) {
      if (preg_match_all($pattern, $source, $matches, PREG_OFFSET_CAPTURE)) {
        foreach ($matches[0] as [, $offset]) {
          $hits[$concern][] = substr_count($source, "\n", 0, $offset) + 1;
        }
      }
    }
    return $hits;
  }

  /**
   * The scanner finds every concern in a known copy and nothing in clean code.
   */
  public function testScannerControls(): void {
    $positives = [
      'lifecycle' => 'const controller = new AbortController();',
      'debounce' => 'const debounce = (func, delay) => {};',
      'motion' => "window.matchMedia('(prefers-reduced-motion: reduce)')",
      'collapse' => 'const slideUp = (target) => {};',
      'focus' => "const FOCUSABLE_SELECTOR = 'a[href]';",
      'keyboard' => "switch (event.key) { case 'ArrowLeft': break; }",
      'autoplay' => 'timer = setInterval(() => nextSlide(state), interval);',
      'swipe' => "wrapper.addEventListener(\n  'touchstart',\n  (event) => {},\n);",
    ];
    foreach ($positives as $concern => $source) {
      $this->assertArrayHasKey($concern, $this->hits($source), "The $concern pattern misses a known copy.");
    }
    $clean = "const { debounce, motion } = Drupal.paragraphsBundles;\nconst relayout = debounce(update, 150, signal);\nif (motion.reducedMotion()) { button.focus(); }\nif (event.key === 'Escape') { close(); }";
    $this->assertSame([], $this->hits($clean), 'The scanner reports a hit in code that uses the base libraries.');
  }

  /**
   * The known positive control is found, on its line.
   */
  public function testKnownPositiveControl(): void {
    $concern = self::CONTROL['concern'];
    $lines = $this->hits(self::CONTROL['source'])[$concern] ?? [];
    $this->assertSame([self::CONTROL['line']], $lines, sprintf('Expected the %s hit at fixture line %d; found lines [%s].', $concern, self::CONTROL['line'], implode(', ', $lines)));
  }

  /**
   * No new local copy appears, and no stale allowlist entry stays.
   */
  public function testNoLocalCopies(): void {
    $scripts = $this->frontScripts();
    // Coverage: one front script from each scanned folder must be seen.
    $this->assertArrayHasKey('js/pb-rolling-digits.js', $scripts, 'js/ is not scanned: the scan is broken.');
    $this->assertArrayHasKey('modules/paragraph_bundle_carousel/js/paragraph-bundle-carousel.js', $scripts, 'modules/ is not scanned: the scan is broken.');

    $new = [];
    $stale = [];
    foreach ($scripts as $file => $source) {
      $found = $this->hits($source);
      $allowed = self::ALLOWLIST[$file] ?? [];
      foreach ($found as $concern => $lines) {
        if (!in_array($concern, $allowed, TRUE)) {
          $library = in_array($concern, ['lifecycle', 'debounce'], TRUE) ? 'widget' : $concern;
          $new[] = sprintf('%s:%s (%s): use paragraphs_bundles/%s', $file, implode(',', $lines), $concern, $library);
        }
      }
      foreach ($allowed as $concern) {
        if (!isset($found[$concern])) {
          $stale[] = "$file ($concern)";
        }
      }
    }
    foreach (array_keys(self::ALLOWLIST) as $file) {
      if (!isset($scripts[$file])) {
        $stale[] = "$file (file gone)";
      }
    }

    $this->assertSame([], $new, "Local copies of a shared concern:\n" . implode("\n", $new));
    $this->assertSame([], $stale, "Allowlist entries that no longer hit; remove them:\n" . implode("\n", $stale));
  }

  /**
   * Admin scripts and front-end libraries never use each other.
   */
  public function testAdminAndFrontStaySeparate(): void {
    $root = $this->root();
    $declaring = $this->librariesByScript();
    $this->assertSame([], array_intersect(self::ADMIN_FILES, array_keys(self::ALLOWLIST)), 'An admin script is on the front-end allowlist.');

    $admin = [];
    $problems = [];
    foreach (self::ADMIN_FILES as $file) {
      $this->assertFileExists($root . '/' . $file);
      if (preg_match('/Drupal\.paragraphsBundles\b/', (string) file_get_contents($root . '/' . $file))) {
        $problems[] = "$file uses Drupal.paragraphsBundles, which is front-end only";
      }
      if (!isset($declaring[$file])) {
        $problems[] = "$file: declared by no *.libraries.yml, so its dependencies cannot be checked";
        continue;
      }
      $admin += $declaring[$file];
    }

    // A front library ships JavaScript and none of it is an admin script.
    $front = [];
    foreach ($declaring as $file => $libraries) {
      if (!in_array($file, self::ADMIN_FILES, TRUE)) {
        $front += $libraries;
      }
    }
    $front = array_diff_key($front, $admin);

    foreach ($admin as $library => $dependencies) {
      foreach (array_intersect($dependencies, array_keys($front)) as $dependency) {
        $problems[] = "Admin library $library depends on front library $dependency";
      }
    }
    foreach ($front as $library => $dependencies) {
      foreach (array_intersect($dependencies, array_keys($admin)) as $dependency) {
        $problems[] = "Front library $library depends on admin library $dependency";
      }
    }
    $this->assertNotEmpty($admin, 'No admin library found: the scan is broken.');
    $this->assertNotEmpty($front, 'No front library found: the scan is broken.');
    $this->assertSame([], $problems, "Admin and front end mixed:\n" . implode("\n", $problems));
  }

  /**
   * Each base file exists and is the only file of its library.
   */
  public function testBaseLibrariesDeclared(): void {
    $root = $this->root();
    $libraries = Yaml::decode((string) file_get_contents($root . '/paragraphs_bundles.libraries.yml'));
    foreach (self::BASE_FILES as $file => $id) {
      $this->assertFileExists($root . '/' . $file);
      $this->assertArrayHasKey($id, $libraries, "Library paragraphs_bundles/$id is missing.");
      $this->assertSame([$file], array_keys($libraries[$id]['js'] ?? []), "paragraphs_bundles/$id must ship exactly $file.");
    }
  }

  /**
   * A base file using another base library's helper depends on that library.
   *
   * A base file's own members (`Drupal.paragraphsBundles.<own> = ...`) are not
   * a use. Without the dependency, the other base file may load later and the
   * destructuring at load time throws.
   */
  public function testBaseFilesDependOnTheHelpersTheyUse(): void {
    $root = $this->root();
    $libraries = Yaml::decode((string) file_get_contents($root . '/paragraphs_bundles.libraries.yml'));
    $checked = 0;
    $missing = [];
    foreach (self::BASE_FILES as $file => $id) {
      $dependencies = $libraries[$id]['dependencies'] ?? [];
      foreach ($this->usedHelpers((string) file_get_contents($root . '/' . $file)) as $helper) {
        if (self::HELPERS[$helper] === "paragraphs_bundles/$id") {
          continue;
        }
        $checked++;
        if (!in_array(self::HELPERS[$helper], $dependencies, TRUE)) {
          $missing[] = sprintf('%s uses %s; library paragraphs_bundles/%s lacks %s', $file, $helper, $id, self::HELPERS[$helper]);
        }
      }
    }
    $this->assertGreaterThan(0, $checked, 'No base file uses another base helper: the scan is broken.');
    $this->assertSame([], $missing, "Missing base library dependencies between base files:\n" . implode("\n", $missing));
  }

  /**
   * The shared library list agrees across its three homes.
   *
   * The members the base files export, read from the scripts that
   * paragraphs_bundles.libraries.yml ships, must equal HELPERS; and the set
   * of their libraries must equal the base libraries of BASE_FILES and the
   * shared alternation of PatternRepository::LIBRARY_PATTERN.
   */
  public function testSharedLibraryListAgrees(): void {
    $root = $this->root();
    $exported = [];
    foreach (Yaml::decode((string) file_get_contents($root . '/paragraphs_bundles.libraries.yml')) as $id => $definition) {
      foreach (array_keys($definition['js'] ?? []) as $script) {
        $source = (string) file_get_contents($root . '/' . ltrim((string) $script, '/'));
        if (preg_match_all('/\bDrupal\.paragraphsBundles\.(\w+)\s*=(?!=)/', $source, $matches)) {
          foreach ($matches[1] as $member) {
            $exported[$member] = "paragraphs_bundles/$id";
          }
        }
      }
    }
    $helpers = self::HELPERS;
    ksort($exported);
    ksort($helpers);
    $this->assertSame($helpers, $exported, 'HELPERS differs from the members the base files export.');

    $fromHelpers = array_values(array_unique(self::HELPERS));
    $fromBaseFiles = array_map(static fn (string $id): string => "paragraphs_bundles/$id", array_values(self::BASE_FILES));
    $this->assertSame(1, preg_match('#paragraphs_bundles/\(\?:([a-z_|]+)\)#', PatternRepository::LIBRARY_PATTERN, $match), 'LIBRARY_PATTERN has no shared-library alternation: this test must be updated with it.');
    $fromPattern = array_map(static fn (string $id): string => "paragraphs_bundles/$id", explode('|', $match[1]));
    sort($fromHelpers);
    sort($fromBaseFiles);
    sort($fromPattern);
    $this->assertSame($fromBaseFiles, $fromHelpers, 'HELPERS and BASE_FILES name different base libraries.');
    $this->assertSame($fromBaseFiles, $fromPattern, 'PatternRepository::LIBRARY_PATTERN and BASE_FILES name different base libraries.');
  }

  /**
   * A script using a Drupal.paragraphsBundles helper depends on its library.
   */
  public function testHelperUsersDependOnTheirLibrary(): void {
    $declaring = $this->librariesByScript();
    $missing = [];
    foreach ($this->frontScripts() as $file => $source) {
      $used = $this->usedHelpers($source);
      // Pattern scripts declare in pattern.yml: see the test below.
      if ($used === [] || str_starts_with($file, self::PATTERNS_DIR . '/')) {
        continue;
      }
      if (!isset($declaring[$file])) {
        $missing[] = "$file: declared by no *.libraries.yml, so its dependencies cannot be checked";
        continue;
      }
      foreach ($declaring[$file] as $library => $dependencies) {
        foreach ($used as $helper) {
          if (!in_array(self::HELPERS[$helper], $dependencies, TRUE)) {
            $missing[] = sprintf('%s uses %s; library %s lacks %s', $file, $helper, $library, self::HELPERS[$helper]);
          }
        }
      }
    }
    $this->assertSame([], $missing, "Missing base library dependencies:\n" . implode("\n", $missing));
  }

  /**
   * A Pattern script using a helper declares its library in pattern.yml.
   *
   * PatternHooks::libraryInfoBuild() builds each Pattern library from its
   * folder's `libraries:` list after PatternRepository has dropped every id
   * outside LIBRARY_PATTERN. A dropped id fails silently on a site, and so
   * does a dependency on a library that does not exist (core skips it), so
   * both are red here. An admin library (`-admin`) is red too: front end and
   * admin never mix. So is a helper used without its library declared.
   */
  public function testPatternHelperUsersDeclareTheirLibrary(): void {
    $root = $this->root();
    $defined = $this->definedLibraries();
    $folders = glob($root . '/' . self::PATTERNS_DIR . '/*/*', GLOB_ONLYDIR) ?: [];
    $this->assertNotEmpty($folders, 'No Pattern folder found: the scan is broken.');

    $problems = [];
    foreach ($folders as $folder) {
      $relative = substr($folder, strlen($root) + 1);
      $scripts = glob($folder . '/*.js') ?: [];
      if (!is_file($folder . '/pattern.yml')) {
        if ($scripts !== []) {
          $problems[] = "$relative: has a script but no pattern.yml, so the script is never loaded";
        }
        continue;
      }
      $data = Yaml::decode((string) file_get_contents($folder . '/pattern.yml'));
      $declared = is_array($data) ? ($data['libraries'] ?? []) : [];
      if (!is_array($declared) || !array_is_list($declared)) {
        $problems[] = "$relative/pattern.yml: libraries must be a list of library ids";
        continue;
      }
      foreach ($declared as $library) {
        if (!is_string($library) || preg_match(PatternRepository::LIBRARY_PATTERN, $library) !== 1) {
          $problems[] = sprintf('%s/pattern.yml: %s is not an allowed library id (PatternRepository::LIBRARY_PATTERN), so it is dropped', $relative, json_encode($library));
        }
        if (is_string($library) && str_ends_with($library, '-admin')) {
          $problems[] = "$relative/pattern.yml: $library is an admin library; a Pattern is front end only";
        }
        if (is_string($library) && !isset($defined[$library])) {
          $problems[] = "$relative/pattern.yml: $library is defined by no *.libraries.yml, so core skips it and the script loads out of order";
        }
      }
      foreach ($scripts as $script) {
        foreach ($this->usedHelpers((string) file_get_contents($script)) as $helper) {
          if (!in_array(self::HELPERS[$helper], $declared, TRUE)) {
            $problems[] = sprintf('%s/%s uses %s; pattern.yml libraries lacks %s', $relative, basename($script), $helper, self::HELPERS[$helper]);
          }
        }
      }
    }
    $this->assertSame([], $problems, "Pattern library declarations:\n" . implode("\n", $problems));
  }

  /**
   * Every library a pattern.yml declares is used by the Pattern's script.
   *
   * Scoped to Patterns that declare `libraries:`. A shared id is used when the
   * script uses its Drupal.paragraphsBundles helper (see usedHelpers()). A
   * bundle id, `paragraph_bundle_<type>/...`, is used when the script selects
   * that bundle's markup: a `.pb-<type>` class, underscores as hyphens (the
   * accordion's is `.pb-accordion__button`, from
   * paragraph--accordion-bundle.html.twig).
   */
  public function testPatternDeclaredLibrariesAreUsed(): void {
    $root = $this->root();
    $checked = 0;
    $problems = [];
    foreach (glob($root . '/' . self::PATTERNS_DIR . '/*/*/pattern.yml') ?: [] as $file) {
      $data = Yaml::decode((string) file_get_contents($file));
      $declared = is_array($data) ? ($data['libraries'] ?? NULL) : NULL;
      if (!is_array($declared) || $declared === []) {
        continue;
      }
      $folder = dirname($file);
      $relative = substr($folder, strlen($root) + 1);
      $source = '';
      foreach (glob($folder . '/*.js') ?: [] as $script) {
        $source .= (string) file_get_contents($script) . "\n";
      }
      if ($source === '') {
        $problems[] = "$relative/pattern.yml declares libraries but the Pattern has no script";
        continue;
      }
      $used = $this->usedHelpers($source);
      foreach ($declared as $library) {
        $checked++;
        if (!is_string($library)) {
          // Reported by testPatternHelperUsersDeclareTheirLibrary().
          continue;
        }
        // One library can ship several helpers (widget: attachWidgets,
        // debounce, cssUrl); using any of them is a use.
        $members = array_keys(self::HELPERS, $library, TRUE);
        if ($members !== []) {
          if (array_intersect($members, $used) === []) {
            $problems[] = sprintf('%s/pattern.yml declares %s, but the script uses none of Drupal.paragraphsBundles.%s', $relative, $library, implode(', .', $members));
          }
          continue;
        }
        if (preg_match('#^paragraph_bundle_([a-z0-9_]+)/#', $library, $match) === 1) {
          $class = 'pb-' . str_replace('_', '-', $match[1]);
          if (preg_match('/\.' . preg_quote($class, '/') . '(?![a-z0-9-])/', $source) !== 1) {
            $problems[] = sprintf('%s/pattern.yml declares %s, but the script never selects .%s markup', $relative, $library, $class);
          }
          continue;
        }
        $problems[] = sprintf('%s/pattern.yml declares %s, which has no usage rule here (add one with its first use)', $relative, $library);
      }
    }
    $this->assertGreaterThan(0, $checked, 'No pattern.yml declares libraries: the scan is broken.');
    $this->assertSame([], $problems, "Declared Pattern libraries not used:\n" . implode("\n", $problems));
  }

  /**
   * Returns the Drupal.paragraphsBundles members a source uses.
   *
   * Both `Drupal.paragraphsBundles.collapse` and
   * `const { collapse } = Drupal.paragraphsBundles` count.
   *
   * @return list<string>
   *   Keys of self::HELPERS.
   */
  private function usedHelpers(string $source): array {
    $names = [];
    if (preg_match_all('/Drupal\.paragraphsBundles\.(\w+)/', $source, $matches)) {
      $names = $matches[1];
    }
    if (preg_match_all('/\{([^{}]*)\}\s*=\s*Drupal\.paragraphsBundles\b/', $source, $matches)) {
      foreach ($matches[1] as $list) {
        foreach (explode(',', $list) as $part) {
          $names[] = trim(explode(':', $part)[0]);
        }
      }
    }
    return array_values(array_intersect(array_keys(self::HELPERS), $names));
  }

  /**
   * Returns every library id the module and its sub-modules define.
   *
   * @return array<string, true>
   *   Keys are `<module>/<library>` ids.
   */
  private function definedLibraries(): array {
    $root = $this->root();
    $ids = [];
    foreach ($this->moduleFiles($root) as $file) {
      $name = $file->getFilename();
      if (!$file->isFile() || !str_ends_with($name, '.libraries.yml')) {
        continue;
      }
      $module = substr($name, 0, -strlen('.libraries.yml'));
      foreach (array_keys(Yaml::decode((string) file_get_contents($file->getPathname())) ?? []) as $library) {
        $ids["$module/$library"] = TRUE;
      }
    }
    return $ids;
  }

  /**
   * Maps each script the module ships to the libraries that ship it.
   *
   * @return array<string, array<string, list<string>>>
   *   Script path => library name => its dependencies.
   */
  private function librariesByScript(): array {
    $root = $this->root();
    $map = [];
    foreach ($this->moduleFiles($root) as $file) {
      $name = $file->getFilename();
      if (!$file->isFile() || !str_ends_with($name, '.libraries.yml')) {
        continue;
      }
      $directory = substr($file->getPath(), strlen($root) + 1);
      $module = substr($name, 0, -strlen('.libraries.yml'));
      $libraries = Yaml::decode((string) file_get_contents($file->getPathname())) ?? [];
      foreach ($libraries as $library => $definition) {
        foreach (array_keys($definition['js'] ?? []) as $script) {
          $map[ltrim($directory . '/' . ltrim((string) $script, '/'), '/')]["$module/$library"] = $definition['dependencies'] ?? [];
        }
      }
    }
    return $map;
  }

}
