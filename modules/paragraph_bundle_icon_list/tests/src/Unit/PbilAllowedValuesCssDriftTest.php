<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraph_bundle_icon_list\Unit;

// cspell:ignore pbil

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Yaml\Yaml;

/**
 * The stored size and gap choices and the stylesheet name the same keys.
 *
 * WHY THIS EXISTS. The editor picks a key (`em1_25`, `px16`) from a list_string
 * field. The template prints it as a class (`pb-icon-list--size-em1-25`) and
 * css/paragraph-bundle-icon-list.css turns that class into a value. A key with
 * no class is a choice that silently does nothing; a class with no key is dead
 * CSS that looks like a feature. Neither raises an error anywhere, and a value
 * added to the YAML alone looks finished in the form. This test is the drift
 * check for that one fact (the allowed keys), which lives in two files.
 *
 * NO DRUPAL, NO DATABASE. The subjects are the shipped files on disk.
 *
 * The class for a key is `pb-icon-list--{kind}-` followed by the key with each
 * underscore turned into a hyphen: that is what the template's `clean_class`
 * does to a key made only of lowercase letters, digits and underscores, which
 * ::testKeysAreSafeInClassNames pins.
 */
#[Group('paragraphs_bundles')]
final class PbilAllowedValuesCssDriftTest extends TestCase {

  /**
   * Kind => storage field name.
   *
   * The default key of each is read from the field instance and from the
   * template below, not stated here.
   */
  private const array KINDS = [
    'size' => 'pb_display_icon_list_size',
    'gap' => 'pb_display_icon_list_gap',
  ];

  /**
   * Module root.
   */
  private static function root(): string {
    return dirname(__DIR__, 3);
  }

  /**
   * The stylesheet with its comments removed.
   *
   * The file header talks about `pb-icon-list--size-{key}`; a comment must
   * never count as a rule.
   */
  private static function css(): string {
    $css = (string) file_get_contents(self::root() . '/css/paragraph-bundle-icon-list.css');
    return (string) preg_replace('#/\*.*?\*/#s', '', $css);
  }

  /**
   * Allowed keys of one storage, in file order.
   *
   * @return list<string>
   *   The `value` of every allowed_values item.
   */
  private static function storageKeys(string $field): array {
    $data = Yaml::parseFile(self::root() . '/config/optional/field.storage.paragraph.' . $field . '.yml');
    $keys = [];
    foreach ($data['settings']['allowed_values'] ?? [] as $item) {
      $keys[] = (string) $item['value'];
    }
    return $keys;
  }

  /**
   * The key a field instance ships as its default.
   */
  private static function fieldDefault(string $field): string {
    $data = Yaml::parseFile(self::root() . '/config/optional/field.field.paragraph.icon_list_bundle.' . $field . '.yml');
    return (string) ($data['default_value'][0]['value'] ?? '');
  }

  /**
   * The class suffixes the stylesheet defines for one kind.
   *
   * @param string $css
   *   Stylesheet text, comments removed.
   * @param string $kind
   *   Either `size` or `gap`.
   *
   * @return list<string>
   *   Suffixes after `pb-icon-list--{kind}-`, in file order, unique.
   */
  private static function cssSuffixes(string $css, string $kind): array {
    preg_match_all('/\.pb-icon-list--' . preg_quote($kind, '/') . '-([a-z0-9-]+)/', $css, $matches);
    return array_values(array_unique($matches[1]));
  }

  /**
   * The declared value of the custom property in the rule for a class.
   *
   * @return string|null
   *   The value, or NULL when no rule for that class sets the property.
   */
  private static function cssValueForClass(string $css, string $class, string $property): ?string {
    $pattern = '/\.' . preg_quote($class, '/') . '\s*\{[^}]*?' . preg_quote($property, '/') . ':\s*([^;}]+)[;}]/';
    return preg_match($pattern, $css, $m) === 1 ? trim($m[1]) : NULL;
  }

  /**
   * Data provider: one case per kind.
   *
   * @return \Generator<string, array{string, string}>
   *   Kind and storage field name.
   */
  public static function kindProvider(): \Generator {
    foreach (self::KINDS as $kind => $field) {
      yield $kind => [$kind, $field];
    }
  }

  /**
   * Every stored key has its class, and every class has its key.
   */
  #[DataProvider('kindProvider')]
  public function testKeysAndClassesMatchBothWays(string $kind, string $field): void {
    $keys = self::storageKeys($field);
    $this->assertNotSame([], $keys, sprintf('%s ships allowed values; an empty list means the read is broken.', $field));

    $expected = array_map(static fn (string $key): string => str_replace('_', '-', $key), $keys);
    $found = self::cssSuffixes(self::css(), $kind);
    $this->assertNotSame([], $found, 'The stylesheet defines classes; none found means the scan is broken.');

    $this->assertSame(
      [],
      array_values(array_diff($expected, $found)),
      sprintf('These %s keys are stored but the stylesheet has no pb-icon-list--%s-* class for them; choosing one would do nothing.', $kind, $kind),
    );
    $this->assertSame(
      [],
      array_values(array_diff($found, $expected)),
      sprintf('The stylesheet defines pb-icon-list--%s-* classes that no stored key can produce.', $kind),
    );
  }

  /**
   * No key is allowed to make two keys one class.
   *
   * `em1_25` and `em1-25` would both become `em1-25`. Keys carry no hyphen, so
   * the underscore-to-hyphen step is one-to-one.
   */
  #[DataProvider('kindProvider')]
  public function testKeysAreSafeInClassNames(string $kind, string $field): void {
    $keys = self::storageKeys($field);
    foreach ($keys as $key) {
      $this->assertMatchesRegularExpression('/^[a-z0-9_]+$/', $key, sprintf('Key "%s" is not a plain lowercase class-safe key.', $key));
    }
    $classes = array_map(static fn (string $key): string => str_replace('_', '-', $key), $keys);
    $this->assertSame(count($keys), count(array_unique($classes)), sprintf('Two %s keys map to the same class.', $kind));
  }

  /**
   * The shipped default is an allowed key, and the template falls back to it.
   */
  #[DataProvider('kindProvider')]
  public function testTheDefaultIsAnAllowedKeyAndTheTemplateAgrees(string $kind, string $field): void {
    $default = self::fieldDefault($field);
    $this->assertContains($default, self::storageKeys($field), sprintf('The %s default "%s" is not an allowed value.', $kind, $default));

    $template = (string) file_get_contents(self::root() . '/templates/paragraph--icon-list-bundle.html.twig');
    $this->assertSame(
      1,
      preg_match("/pb_field_value\\('" . preg_quote($field, '/') . "',\\s*'([a-z0-9_]+)'\\)/", $template, $m),
      sprintf('The template reads %s with a fallback key.', $field),
    );
    $this->assertSame($default, $m[1], sprintf('The template falls back to a different %s key than the field default; a list saved before the field existed would render differently from a new one.', $kind));
  }

  /**
   * The stylesheet's own defaults equal the rule of the default key.
   *
   * An unknown or missing key matches no class, so the base rule is what shows.
   * It must therefore say what the default key says.
   */
  #[DataProvider('kindProvider')]
  public function testTheBaseValueEqualsTheDefaultKeyValue(string $kind, string $field): void {
    $css = self::css();
    $property = '--pb-icon-list-' . $kind;
    $default_class = 'pb-icon-list__inner.pb-icon-list--' . $kind . '-' . str_replace('_', '-', self::fieldDefault($field));

    $base = self::cssValueForClass($css, 'pb-icon-list__inner', $property);
    $for_default = self::cssValueForClass($css, $default_class, $property);

    $this->assertNotNull($base, sprintf('The base .pb-icon-list__inner rule sets %s.', $property));
    $this->assertNotNull($for_default, sprintf('The rule for the default key sets %s.', $property));
    $this->assertSame($for_default, $base, sprintf('The base %s differs from the default key rule, so an unknown stored key shows a different %s than the default choice.', $kind, $kind));
  }

  /**
   * Every class rule sets the variable of its own kind, and only that.
   */
  #[DataProvider('kindProvider')]
  public function testEachClassSetsItsOwnVariable(string $kind, string $field): void {
    $css = self::css();
    foreach (self::storageKeys($field) as $key) {
      $class = 'pb-icon-list--' . $kind . '-' . str_replace('_', '-', $key);
      $value = self::cssValueForClass($css, $class, '--pb-icon-list-' . $kind);
      $this->assertNotNull($value, sprintf('.%s sets --pb-icon-list-%s.', $class, $kind));
      $this->assertMatchesRegularExpression('/^[0-9.]+(em|px)$/', (string) $value, sprintf('.%s sets a plain number with em or px, got "%s".', $class, $value));
    }
  }

  /**
   * The instrument can see an extra class: a control for the scan itself.
   *
   * A scan that can never find an unexpected class would pass the both-ways
   * test above in silence. This feeds it one and requires it to be seen.
   */
  public function testTheScanSeesAnUnexpectedClass(): void {
    $fixture = '.paragraphs-bundles.pb-icon-list .pb-icon-list__inner.pb-icon-list--size-px99 { --pb-icon-list-size: 99px; }';
    $this->assertSame(['px99'], self::cssSuffixes($fixture, 'size'));
    $this->assertSame([], self::cssSuffixes($fixture, 'gap'));
    $this->assertSame('99px', self::cssValueForClass($fixture, 'pb-icon-list__inner.pb-icon-list--size-px99', '--pb-icon-list-size'));
  }

}
