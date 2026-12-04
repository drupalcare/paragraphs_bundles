<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Unit;

use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use PHPUnit\Framework\TestCase;

/**
 * Pins the panel colour gate of the Tray, Drawer and Bloom modal Patterns.
 *
 * THE RULE. The editor's Text colour reaches the panel's words only together
 * with this modal's own Background (Text hover: with Background hover or
 * Background). Otherwise the Pattern's own ink is used. The reset sits on the
 * panel's header, body and footer, never on `*`. Hover changes `color` only,
 * with one exception: when this modal's Background hover and Text hover are
 * both set, the panel-hover rule on the header, body and footer also moves
 * `--pb-tx` to the gated Text hover, so content without its own Text colour
 * stays readable on the hover ground. Nested paragraphs that set their own
 * Text colour or hover keep it.
 *
 * G4 RULE. When this modal's Background hover is set, no Text hover is set and
 * the panel would show the Pattern's own ink, hovering sets the panel's text
 * token to black or white, whichever has the higher WCAG contrast on the
 * Background hover (`--pb-pattern-panel-tx-auto`, threshold 0.1797). In every
 * other case nothing changes.
 *
 * WHY THIS EXISTS. Build 2 reset the properties on `> *` and redeclared
 * `--pb-tx` in a `:hover` rule: nested paragraphs took the panel's hover and
 * the colour inheritance contract failed. This test goes red if that returns,
 * or if one of the three stylesheets drifts from the others.
 *
 * K5 (2026-12-04): hover moved only `color`, so a nested Simple paragraph kept
 * the Pattern ink on the Background hover ground (2.16:1). The narrowed pin
 * allows `--pb-tx` in exactly the panel-hover rule, with the gated value.
 *
 * G4 (2026-12-04): Background hover without Text hover left the Pattern ink on
 * the hover ground (2.16:1).
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
class PbModalPatternPanelGateTest extends TestCase {

  /**
   * Pattern name => ink custom property.
   */
  private const array PATTERNS = [
    'tray' => 'var(--pb-pattern-ink)',
    'drawer' => 'var(--pb-pattern-ink)',
    'bloom' => 'var(--pb-pattern-stage-color)',
  ];

  /**
   * The auto hover text token: black or white from the Background hover.
   */
  private const string AUTO = '--pb-pattern-panel-tx-auto: color(from var(--pb-bg-h) srgb-linear clamp(0, (0.1797 - (0.2126 * r + 0.7152 * g + 0.0722 * b)) * 1e9, 1) clamp(0, (0.1797 - (0.2126 * r + 0.7152 * g + 0.0722 * b)) * 1e9, 1) clamp(0, (0.1797 - (0.2126 * r + 0.7152 * g + 0.0722 * b)) * 1e9, 1));';

  private const string CONTAINERS = ':is(.pb-modal__header, .pb-modal__body, .pb-modal__footer)';

  /**
   * Returns a Pattern's stylesheet without comments.
   */
  private function css(string $name): string {
    $path = dirname(__DIR__, 3) . '/modules/paragraphs_bundles_patterns/patterns/modal_bundle/' . $name . '/pb-pattern-modal-' . $name . '.css';
    $this->assertFileExists($path);
    $css = (string) file_get_contents($path);
    return (string) preg_replace('!/\*.*?\*/!s', '', $css);
  }

  /**
   * The selector prefix of a Pattern's panel.
   */
  private function panel(string $name): string {
    return '.paragraphs-bundles.pb-modal.pb-pattern--modal-' . $name . ' > .pb-modal__dialog > .pb-modal__content > .pb-modal__inner';
  }

  /**
   * Returns the body of the rule whose selector is exactly the given one.
   */
  private function ruleBody(string $css, string $selector): ?string {
    $pattern = '/(?:^|\})\s*' . preg_quote($selector, '/') . '\s*\{([^{}]*)\}/';
    return preg_match($pattern, $css, $m) ? $m[1] : NULL;
  }

  /**
   * Problems in one stylesheet: a list of messages, empty when it is right.
   *
   * @return list<string>
   *   Problems.
   */
  private function problems(string $name, string $ink, string $css): array {
    $problems = [];
    $panel = $this->panel($name);

    $body = $this->ruleBody($css, $panel);
    if ($body === NULL) {
      return ['no panel rule'];
    }
    if (!preg_match('/--pb-bg:\s*initial;/', $body)) {
      $problems[] = 'panel rule lacks --pb-bg: initial';
    }
    if (!str_contains($body, '--pb-pattern-panel-tx: color-mix(in sRGB, var(--pb-tx) 100%, var(--pb-bg) 0%);')) {
      $problems[] = 'text gate is not in the required shape';
    }
    if (!str_contains($body, '--pb-pattern-panel-tx-h: color-mix(in sRGB, var(--pb-tx-h) 100%, var(--pb-bg-h, var(--pb-bg)) 0%);')) {
      $problems[] = 'hover gate is not in the required shape';
    }
    if (!str_contains($body, '--pb-pattern-panel-tx-hbg: color-mix(in sRGB, var(--pb-tx-h) 100%, var(--pb-bg-h) 0%);')) {
      $problems[] = 'hover-ground gate is not in the required shape';
    }
    if (!str_contains($body, self::AUTO)) {
      $problems[] = 'auto hover text is not in the required shape';
    }

    $reset = $this->ruleBody($css, $panel . ' > ' . self::CONTAINERS);
    if ($reset === NULL) {
      $problems[] = 'container reset rule missing (subject must be the header, body and footer)';
    }
    else {
      $expected = '--pb-tx: var(--pb-pattern-panel-tx, ' . $ink . ');';
      if (!str_contains($reset, $expected)) {
        $problems[] = 'container reset lacks ' . $expected;
      }
      if (!str_contains($reset, '--pb-tx-h: var(--pb-pattern-panel-tx-h);')) {
        $problems[] = 'container reset lacks the gated --pb-tx-h';
      }
    }
    if (preg_match('/' . preg_quote($panel, '/') . '(?::hover)?\s*>\s*\*\s*\{/', $css)) {
      $problems[] = 'a panel rule targets "> *"';
    }

    $hoverSelector = $panel . ':hover > ' . self::CONTAINERS;
    $hoverTx = '--pb-tx: var(--pb-pattern-panel-tx-hbg, var(--pb-pattern-panel-tx, var(--pb-pattern-panel-tx-auto, ' . $ink . ')));';
    $hover = $this->ruleBody($css, $hoverSelector);
    if ($hover === NULL || !str_contains($hover, $hoverTx) || !str_contains($hover, 'color: var(--pb-tx-h, var(--pb-tx));')) {
      $problems[] = 'hover rule must set ' . $hoverTx . ' and color: var(--pb-tx-h, var(--pb-tx)) on the containers';
    }

    preg_match_all('/([^{}]+)\{([^{}]*)\}/', $css, $rules, PREG_SET_ORDER);
    foreach ($rules as $rule) {
      if (!str_contains($rule[1], ':hover')) {
        continue;
      }
      $isPanelHover = trim($rule[1]) === $hoverSelector;
      // Only the panel-hover rule may declare --pb-tx, and only the gated
      // value; --pb-tx-h is never declared in a :hover rule.
      $declaresTx = preg_match('/(?<![\w-])--pb-tx\s*:/', $rule[2]);
      $declaresTxH = preg_match('/--pb-tx-h\s*:/', $rule[2]);
      if ($declaresTxH || ($declaresTx && (!$isPanelHover || !str_contains($rule[2], $hoverTx)))) {
        $problems[] = 'a :hover rule declares a --pb-tx property: ' . trim($rule[1]);
      }
    }
    return $problems;
  }

  /**
   * Normalises the gate block of a stylesheet for comparison.
   */
  private function gateBlock(string $name, string $ink, string $css): string {
    preg_match('/--pb-bg: initial;.*?--pb-pattern-panel-tx-auto:[^;]+;/s', $css, $panel);
    $reset = $this->ruleBody($css, $this->panel($name) . ' > ' . self::CONTAINERS) ?? '';
    $hover = $this->ruleBody($css, $this->panel($name) . ':hover > ' . self::CONTAINERS) ?? '';
    return str_replace([$ink, $name], ['INK', 'NAME'], ($panel[0] ?? '') . $reset . $hover);
  }

  /**
   * Each Pattern's panel gate has the required shape.
   */
  public function testEachPatternGate(): void {
    foreach (self::PATTERNS as $name => $ink) {
      $this->assertSame([], $this->problems($name, $ink, $this->css($name)), $name);
    }
  }

  /**
   * The three gate blocks are identical once the Pattern name and ink go.
   */
  public function testGatesDoNotDrift(): void {
    $blocks = [];
    foreach (self::PATTERNS as $name => $ink) {
      $blocks[$name] = preg_replace('/\s+/', ' ', $this->gateBlock($name, $ink, $this->css($name)));
      $this->assertNotSame('', $blocks[$name], $name);
    }
    $this->assertCount(1, array_unique($blocks), 'The gate differs between Patterns.');
  }

  /**
   * Positive control: build-two CSS is reported.
   */
  public function testControlCatchesBuildTwo(): void {
    $name = 'tray';
    $ink = self::PATTERNS[$name];
    $bad = str_replace(self::CONTAINERS, '*', $this->css($name));
    $bad .= "\n" . $this->panel($name) . ":hover > * {\n  --pb-tx: red;\n}\n";
    $problems = $this->problems($name, $ink, $bad);
    $this->assertNotEmpty($problems);
    $this->assertContains('a panel rule targets "> *"', $problems);
    $this->assertNotEmpty(array_filter($problems, static fn(string $p): bool => str_starts_with($p, 'a :hover rule declares')));
  }

  /**
   * Positive control: an ungated hover --pb-tx is reported.
   */
  public function testControlCatchesUngatedHover(): void {
    $name = 'tray';
    $ink = self::PATTERNS[$name];
    $css = $this->css($name);
    $good = '--pb-tx: var(--pb-pattern-panel-tx-hbg, var(--pb-pattern-panel-tx, var(--pb-pattern-panel-tx-auto, ' . $ink . ')));';
    $this->assertStringContainsString($good, $css);
    $bad = str_replace($good, '--pb-tx: var(--pb-tx-h);', $css);
    $problems = $this->problems($name, $ink, $bad);
    $this->assertNotEmpty(array_filter($problems, static fn(string $p): bool => str_starts_with($p, 'a :hover rule declares')));
  }

  /**
   * Positive control: an auto hover text with a Background hover fallback.
   */
  public function testControlCatchesUngatedAuto(): void {
    $name = 'tray';
    $ink = self::PATTERNS[$name];
    $css = $this->css($name);
    $this->assertStringContainsString('var(--pb-bg-h) srgb-linear', $css);
    $bad = str_replace('var(--pb-bg-h) srgb-linear', 'var(--pb-bg-h, white) srgb-linear', $css);
    $problems = $this->problems($name, $ink, $bad);
    $this->assertContains('auto hover text is not in the required shape', $problems);
  }

  /**
   * The auto threshold keeps both black and white at 4.5:1 or better.
   */
  public function testAutoThresholdMeetsAa(): void {
    $this->assertSame(1, preg_match('/\(([0-9.]+) - \(0\.2126/', self::AUTO, $m));
    $threshold = (float) $m[1];
    $this->assertGreaterThanOrEqual(4.5, 1.05 / ($threshold + 0.05), 'White below the threshold.');
    $this->assertGreaterThanOrEqual(4.5, ($threshold + 0.05) / 0.05, 'Black at or above the threshold.');
  }

}
