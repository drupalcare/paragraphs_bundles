<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles_patterns\Unit;

use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\TestCase;

/**
 * Pattern photos keep their frame's box for users who see contextual links.
 *
 * For a user with "access contextual links", core adds `.contextual-region`
 * (position: relative) to the media wrapper between a Pattern's image frame
 * and its absolutely positioned photo. The photo then sizes against that
 * zero-height wrapper and disappears. The fix is one rule in
 * css/pb-patterns-base.css that keeps that wrapper static inside every
 * `.paragraphs-bundles.pb-pattern` root. An earlier fix covered hero Patterns
 * only and had no guard, so the bug came back (2026-12-03).
 *
 * This guard fails when:
 * - the base rule is gone, changed, nested in an at-rule or not static;
 * - a Pattern stylesheet positions an image absolutely under a root the base
 *   rule does not cover (one without `.paragraphs-bundles` and a Pattern
 *   class). Every element with a `pb-pattern--*` class also has `pb-pattern`:
 *   PatternTreeBuilder::build() writes both, as PatternsTest asserts.
 *
 * The browser side is PbPatternContextualImageJavascriptTest.
 */
#[Group('paragraphs_bundles')]
final class PatternContextualImageCssTest extends TestCase {

  /**
   * The selector of the base rule, whitespace normalized.
   */
  private const BASE_SELECTOR = '.paragraphs-bundles.pb-pattern .contextual-region:has(> [data-contextual-id^="media:"])';

  /**
   * Removes comments, keeping their newlines.
   */
  private static function stripComments(string $css): string {
    return (string) preg_replace_callback('~/\*.*?\*/~s', static fn(array $m): string => str_repeat("\n", substr_count($m[0], "\n")), $css);
  }

  /**
   * Lists the style rules of a stylesheet, at any nesting depth.
   *
   * @return list<array{selector: string, body: string, depth: int}>
   *   Each rule: its selector list, its declarations and how many blocks
   *   (such as @media) enclose it.
   */
  public static function rules(string $css): array {
    $css = self::stripComments($css);
    $rules = [];
    if (preg_match_all('/([^{}]+)\{([^{}]*)\}/', $css, $matches, PREG_OFFSET_CAPTURE | PREG_SET_ORDER) === FALSE) {
      return [];
    }
    foreach ($matches as $match) {
      $selector = trim((string) preg_replace('/\s+/', ' ', $match[1][0]));
      if ($selector === '' || str_starts_with($selector, '@')) {
        continue;
      }
      $before = substr($css, 0, $match[1][1]);
      $rules[] = [
        'selector' => $selector,
        'body' => $match[2][0],
        'depth' => substr_count($before, '{') - substr_count($before, '}'),
      ];
    }
    return $rules;
  }

  /**
   * Splits a string on a character outside brackets and quotes.
   *
   * @return list<string>
   *   The parts, trimmed, empty ones dropped.
   */
  private static function splitTopLevel(string $value, string $separators): array {
    $parts = [];
    $depth = 0;
    $quote = '';
    $current = '';
    foreach (str_split($value) as $char) {
      if ($quote !== '') {
        $quote = $char === $quote ? '' : $quote;
        $current .= $char;
        continue;
      }
      if ($char === '"' || $char === "'") {
        $quote = $char;
      }
      elseif ($char === '(' || $char === '[') {
        $depth++;
      }
      elseif ($char === ')' || $char === ']') {
        $depth--;
      }
      if ($depth === 0 && str_contains($separators, $char)) {
        $parts[] = trim($current);
        $current = '';
        continue;
      }
      $current .= $char;
    }
    $parts[] = trim($current);
    return array_values(array_filter($parts, static fn(string $part): bool => $part !== ''));
  }

  /**
   * Splits a selector list into selectors.
   *
   * @return list<string>
   *   The selectors.
   */
  public static function selectors(string $list): array {
    return self::splitTopLevel($list, ',');
  }

  /**
   * Splits one selector into its compound selectors, combinators dropped.
   *
   * @return list<string>
   *   The compounds, leftmost first.
   */
  public static function compounds(string $selector): array {
    return self::splitTopLevel($selector, " >+~\n\t");
  }

  /**
   * Tells whether declarations set position: absolute.
   */
  public static function setsAbsolute(string $body): bool {
    return preg_match('/(?:^|;)\s*position\s*:\s*absolute\s*(?:!important\s*)?(?:;|$)/i', $body) === 1;
  }

  /**
   * Tells whether a selector's subject is an image element.
   *
   * The subject is an `img` or `picture`, not a pseudo-element of one.
   */
  public static function targetsImage(string $selector): bool {
    $compounds = self::compounds($selector);
    $subject = (string) end($compounds);
    return preg_match('/^(?:img|picture)(?![\w-])/i', $subject) === 1 && !str_contains($subject, '::');
  }

  /**
   * Tells whether the base rule covers a selector's root.
   *
   * Covered: the leftmost compound carries `.paragraphs-bundles` and either
   * `.pb-pattern` or a `.pb-pattern--*` class.
   */
  public static function isCovered(string $selector): bool {
    $compounds = self::compounds($selector);
    $root = $compounds[0] ?? '';
    return preg_match('/\.paragraphs-bundles(?![\w-])/', $root) === 1
      && preg_match('/\.pb-pattern(?:--[\w-]+)?(?![\w-])/', $root) === 1;
  }

  /**
   * Tells whether a stylesheet holds the base rule, top level and static.
   */
  public static function hasBaseRule(string $css): bool {
    foreach (self::rules($css) as $rule) {
      if ($rule['depth'] !== 0 || !in_array(self::BASE_SELECTOR, self::selectors($rule['selector']), TRUE)) {
        continue;
      }
      if (preg_match('/(?:^|;)\s*position\s*:\s*static\s*(?:;|$)/i', $rule['body']) === 1) {
        return TRUE;
      }
    }
    return FALSE;
  }

  /**
   * Finds absolutely positioned image selectors the base rule does not cover.
   *
   * @return array{checked: int, uncovered: list<string>}
   *   How many image selectors were checked, and the uncovered ones.
   */
  public static function findUncovered(string $css): array {
    $checked = 0;
    $uncovered = [];
    foreach (self::rules($css) as $rule) {
      if (!self::setsAbsolute($rule['body'])) {
        continue;
      }
      foreach (self::selectors($rule['selector']) as $selector) {
        if (!self::targetsImage($selector)) {
          continue;
        }
        $checked++;
        if (!self::isCovered($selector)) {
          $uncovered[] = $selector;
        }
      }
    }
    return ['checked' => $checked, 'uncovered' => $uncovered];
  }

  /**
   * Positive and negative controls: the checks go red on known-bad CSS.
   */
  public function testChecksSeparateGoodFromBad(): void {
    $good = '.paragraphs-bundles.pb-pattern .contextual-region:has(> [data-contextual-id^="media:"]) { position: static; }';
    $this->assertTrue(self::hasBaseRule($good), 'The base rule is found.');
    $this->assertTrue(self::hasBaseRule("/* note */\n.x { color: red; }\n" . $good), 'Found after other rules and comments.');
    $this->assertFalse(self::hasBaseRule(''), 'A missing rule is reported.');
    $this->assertFalse(self::hasBaseRule('.paragraphs-bundles.pb-pattern .contextual-region:has(> [data-contextual-id^="media:"]) { position: relative; }'), 'A rule that is not static is reported.');
    $this->assertFalse(self::hasBaseRule('/* ' . $good . ' */'), 'A commented-out rule is reported.');
    $this->assertFalse(self::hasBaseRule('@media print { ' . $good . ' }'), 'A rule nested in an at-rule is reported.');
    $this->assertFalse(self::hasBaseRule('.pb-hero .contextual-region:has(> [data-contextual-id^="media:"]) { position: static; }'), 'A narrower root is reported.');

    $pattern = <<<'CSS'
.paragraphs-bundles.pb-hero.pb-pattern--hero-x .pb-u-image-full img { position: absolute; inset: 0; }
.paragraphs-bundles.pb-grid.pb-pattern--grid-x .pb-hero:not(.pb-pattern) .pb-u-image-full img,
.pb-hero .pb-u-image-full img { height: 100%; position: absolute; }
@media (min-width: 40em) {
  .pb-slideshow__slide picture { position: absolute; }
}
.pb-hero .pb-u-image-full img::after { position: absolute; }
.pb-hero .pb-u-image-full img { position: relative; }
.pb-hero .pb-u-image-full { position: absolute; }
CSS;
    $found = self::findUncovered($pattern);
    $this->assertSame(4, $found['checked'], 'Image selectors with position: absolute are found, also inside @media.');
    $this->assertSame([
      '.pb-hero .pb-u-image-full img',
      '.pb-slideshow__slide picture',
    ], $found['uncovered']);
  }

  /**
   * The base rule is in the module's base stylesheet, top level and static.
   */
  public function testBaseRuleKeepsMediaWrapperStatic(): void {
    $path = dirname(__DIR__, 3) . '/css/pb-patterns-base.css';
    $css = file_get_contents($path);
    $this->assertIsString($css, 'The base stylesheet is readable.');
    $this->assertTrue(self::hasBaseRule($css), 'css/pb-patterns-base.css must hold, outside any at-rule: ' . self::BASE_SELECTOR . ' { position: static; }');
  }

  /**
   * Every Pattern image positioned absolutely sits under a covered root.
   */
  public function testEveryAbsoluteImageIsCovered(): void {
    $root = dirname(__DIR__, 3);
    $files = glob($root . '/patterns/*/*/*.css') ?: [];
    $this->assertGreaterThan(50, count($files), 'The scan really found the Pattern stylesheets.');
    $checked = 0;
    $problems = [];
    foreach ($files as $path) {
      $css = file_get_contents($path);
      $found = self::findUncovered($css === FALSE ? '' : $css);
      $checked += $found['checked'];
      foreach ($found['uncovered'] as $selector) {
        $problems[] = substr($path, strlen($root) + 1) . ': ' . $selector;
      }
    }
    // Measured 2026-12-03: 26 such selectors across the Pattern stylesheets.
    $this->assertGreaterThan(20, $checked, 'The scan really found the absolutely positioned Pattern images.');
    $this->assertSame([], $problems, "These images are positioned absolutely outside a `.paragraphs-bundles.pb-pattern` root, so the base rule in css/pb-patterns-base.css does not keep their media wrapper static:\n" . implode("\n", $problems));
  }

}
