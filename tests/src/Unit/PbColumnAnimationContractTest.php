<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Unit;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Yaml\Yaml;

/**
 * Every column toggle option an editor can pick has a CSS rule.
 *
 * The script puts the chosen value on the grid as a class; only the
 * stylesheets can make one value look different from another. "No animation"
 * is a zero duration set by the script, and "Slide" is what the grid does
 * without a class, so those two need no rule of their own.
 *
 * A section loads the stylesheet of its own breakpoint only, so every
 * breakpoint file must hold the rules.
 *
 * The icon position setting works the same way and is checked with the same
 * code, which shows the check does find a rule that exists.
 */
#[Group('paragraphs_bundles')]
final class PbColumnAnimationContractTest extends TestCase {

  /**
   * The settings, with the class each value becomes.
   *
   * @return array<string, array{string, string, list<string>}>
   *   Field name, class prefix, and the values that need no rule.
   */
  public static function settingProvider(): array {
    return [
      'two columns icon position' => ['pb_display_2c_icn_pos', 'pb-layout-col__icon-pos--', []],
      'two columns animation' => ['pb_display_2c_anim', 'pb-col-anim-', ['none', 'slide']],
      'three columns animation' => ['pb_display_3c_anim', 'pb-col-anim-', ['none', 'slide']],
    ];
  }

  /**
   * Each value that promises a look of its own is styled.
   *
   * @param string $field
   *   The paragraph field name.
   * @param string $classPrefix
   *   The start of the class the script adds.
   * @param list<string> $withoutRule
   *   Values that need no rule.
   */
  #[DataProvider('settingProvider')]
  public function testEveryOptionHasRule(string $field, string $classPrefix, array $withoutRule): void {
    $module = dirname(__DIR__, 3) . '/modules/paragraph_bundle_layout';
    $script = (string) file_get_contents($module . '/js/paragraph-bundle-layout.js');
    $this->assertStringContainsString('`' . $classPrefix . '${', $script, 'The script builds this class from the setting.');

    $storage = Yaml::parseFile($module . "/config/optional/field.storage.paragraph.$field.yml");
    $values = array_column($storage['settings']['allowed_values'], 'value');
    $this->assertNotSame([], $values, "$field has options.");

    $unstyled = [];
    foreach (self::breakpointStyles() as $file => $css) {
      foreach (array_diff($values, $withoutRule) as $value) {
        // The same change toBemToken() makes in the script.
        $class = $classPrefix . str_replace('_', '-', $value);
        if (!preg_match('/\.' . preg_quote($class, '/') . '(?![\w-])/', $css)) {
          $unstyled[] = "$file: $class";
        }
      }
    }
    $this->assertSame([], $unstyled, "Every option of $field has a CSS rule in every breakpoint file.");
  }

  /**
   * The five files animate the columns with the same rules.
   *
   * The space between two open columns is the column gap, or a padding while a
   * column is closed. Both must change at the same moment, or the open columns
   * move apart during the fade.
   */
  public function testBreakpointFilesFadeAlike(): void {
    $sections = [];
    foreach (self::breakpointStyles() as $file => $css) {
      preg_match_all('/[^{}]*\.pb-col-anim-[^{}]*\{[^{}]*\}/', $css, $rules);
      $sections[$file] = (string) preg_replace(['/pb__\d+/', '/\s+/'], ['pb__N', ' '], implode('', $rules[0]));
      $this->assertMatchesRegularExpression('/\.pb-has-collapsed-col > \[data-col\] \{ transition: padding-inline-start 0s var\(--pb-col-fade-ms\); \}/', $sections[$file], "$file: the padding waits for the fade.");
    }
    $this->assertCount(1, array_unique($sections), 'The fade rules are the same in every breakpoint file.');
  }

  /**
   * Reads the stylesheet of each breakpoint, without comments.
   *
   * @return array<string, string>
   *   The rules, keyed by file name.
   */
  private static function breakpointStyles(): array {
    $styles = [];
    foreach (glob(dirname(__DIR__, 3) . '/modules/paragraph_bundle_layout/css/*-pb-*.css') ?: [] as $file) {
      // A class named only in a comment is not a rule.
      $styles[basename($file)] = (string) preg_replace('~/\*.*?\*/~s', '', (string) file_get_contents($file));
    }
    self::assertCount(5, $styles, 'One stylesheet for each breakpoint.');
    return $styles;
  }

}
