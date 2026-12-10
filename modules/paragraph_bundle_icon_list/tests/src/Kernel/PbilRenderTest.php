<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraph_bundle_icon_list\Kernel;

// cspell:ignore pbil

use Drupal\Core\Render\BubbleableMetadata;
use Drupal\KernelTests\KernelTestBase;
use Drupal\paragraphs\Entity\Paragraph;
use Drupal\Tests\paragraph_bundle_icon_list\Traits\PbilKernelSetupTrait;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * The icon list renders a plain list, hides its icons and needs no JavaScript.
 *
 * Renders through the entity view builder, as PbBundleRenderKernelTest does,
 * and asserts on the markup the acceptance criteria name: one <ul> with one
 * <li> per line, <address> only when the editor turned it on, never a <nav>,
 * every icon box aria-hidden, a linked line named by its words, and the
 * icon module's fade-in JavaScript library never attached.
 *
 * The markup is checked with patterns on the rendered string, not a DOM
 * parser: libxml's HTML parser predates <address> and <nav> rules and can
 * move a <ul> out of an <address>, which would hide exactly the nesting this
 * test is about.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbilRenderTest extends KernelTestBase {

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
   * The link target used by the linked line.
   */
  private const string LINK = 'https://example.com/contact';

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installIconListSchemas();
    $this->container->get('config.installer')->installOptionalConfig();
    $this->enableIconList();
  }

  /**
   * Builds and saves a list of three lines.
   *
   * The lines cover each case the template branches on: an icon only, an icon
   * and a link, and words with no icon at all.
   *
   * @param array<string, mixed> $values
   *   Field values for the list, merged over the defaults used here.
   */
  private function buildList(array $values = []): Paragraph {
    $lines = [];
    foreach ([
      ['pb_content_title' => '12 Main Street', 'pb_content_gms_icon_name' => 'home'],
      [
        'pb_content_title' => 'Call us',
        'pb_content_gms_icon_name' => 'call',
        'pb_content_gms_style' => 'rounded',
        'pb_content_link' => ['uri' => self::LINK, 'title' => ''],
      ],
      ['pb_content_title' => 'Open all day'],
    ] as $line) {
      $item = Paragraph::create(['type' => 'icon_list_item_bundle'] + $line);
      $item->save();
      $lines[] = $item;
    }
    $list = Paragraph::create($values + [
      'type' => 'icon_list_bundle',
      'pb_content_title' => 'Reach us',
      'pb_content_icon_list_address' => 1,
      'pb_icon_list_body' => $lines,
    ]);
    $list->save();
    return $list;
  }

  /**
   * Renders a paragraph.
   *
   * @return array{0: string, 1: list<string>}
   *   The markup and the libraries the render array carries after rendering.
   */
  private function renderParagraph(Paragraph $paragraph): array {
    $build = $this->container->get('entity_type.manager')
      ->getViewBuilder('paragraph')->view($paragraph);
    $html = (string) $this->container->get('renderer')->renderRoot($build);
    $attached = BubbleableMetadata::createFromRenderArray($build)->getAttachments();
    return [$html, $attached['library'] ?? []];
  }

  /**
   * A list of three lines is one <ul> with three direct <li>.
   */
  public function testThreeLinesAreOneListOfThreeItems(): void {
    [$html] = $this->renderParagraph($this->buildList());

    $this->assertSame(1, preg_match_all('#<ul\b#', $html), 'Exactly one <ul>.');
    $this->assertSame(3, preg_match_all('#<li\b#', $html), 'One <li> per line.');
    $this->assertSame(1, preg_match('#<ul class="pb-icon-list__list" role="list">\s*(<li\b.*?</li>\s*){3}</ul>#s', $html), 'The three <li> are the <ul>\'s direct children.');
    $this->assertSame(0, preg_match_all('#<ol\b#', $html), 'Not an ordered list.');
  }

  /**
   * The item root lacks `paragraphs-bundles`; the parent keeps it.
   *
   * The class would reset the parent's `--pb-*-h` hover tokens on every item.
   */
  public function testItemRootLacksTheParagraphsBundlesClass(): void {
    [$html] = $this->renderParagraph($this->buildList());

    $this->assertSame(3, preg_match_all('#<div class="[^"]*\bpb-icon-list-item\b[^"]*"#', $html), 'Three item roots print.');
    $this->assertSame(0, preg_match('#<div class="[^"]*\bpb-icon-list-item\b[^"]*\bparagraphs-bundles\b#', $html), 'No item root carries paragraphs-bundles (class before).');
    $this->assertSame(0, preg_match('#<div class="[^"]*\bparagraphs-bundles\b[^"]*\bpb-icon-list-item\b#', $html), 'No item root carries paragraphs-bundles (class after).');
    $this->assertSame(1, preg_match('#<div class="[^"]*\bparagraphs-bundles\b[^"]*\bpb-icon-list\b#', $html), 'The list root keeps paragraphs-bundles.');
  }

  /**
   * The list is never a navigation landmark.
   */
  public function testThereIsNeverNavLandmark(): void {
    foreach ([0, 1] as $address) {
      [$html] = $this->renderParagraph($this->buildList(['pb_content_icon_list_address' => $address]));
      $this->assertSame(0, preg_match_all('#<nav\b#i', $html), 'No <nav> element.');
      $this->assertStringNotContainsString('role="navigation"', $html);
    }
  }

  /**
   * Address on: the <ul> sits inside one <address>, the title stays outside.
   */
  public function testAddressWrapsTheListAndNotTheTitle(): void {
    [$html] = $this->renderParagraph($this->buildList(['pb_content_icon_list_address' => 1]));

    $this->assertSame(1, preg_match_all('#<address\b#', $html), 'Exactly one <address>.');
    $this->assertSame(1, preg_match('#<address\b[^>]*>.*?<ul\b.*?</ul>.*?</address>#s', $html, $m), 'The list is inside the address.');
    $this->assertStringNotContainsString('Reach us', $m[0], 'A heading is not allowed inside <address>.');
    $this->assertLessThan(strpos($html, '<address'), strpos($html, 'Reach us'), 'The title comes before the address.');
  }

  /**
   * Address off, which is the default: no <address> at all.
   */
  public function testNoAddressWhenOff(): void {
    [$html] = $this->renderParagraph($this->buildList(['pb_content_icon_list_address' => 0]));
    $this->assertSame(0, preg_match_all('#<address\b#', $html), 'No <address> when the box is off.');
    $this->assertSame(1, preg_match_all('#<ul\b#', $html), 'The list still prints.');

    // And a list saved without the field value at all is the same.
    $list = $this->buildList();
    $list->set('pb_content_icon_list_address', []);
    $list->save();
    [$html] = $this->renderParagraph($list);
    $this->assertSame(0, preg_match_all('#<address\b#', $html));
  }

  /**
   * Every icon box is hidden from assistive technology; a line may have none.
   */
  public function testEveryIconBoxIsAriaHidden(): void {
    [$html] = $this->renderParagraph($this->buildList());

    $boxes = preg_match_all('#class="pb-icon-list__icon"#', $html);
    $hidden = preg_match_all('#<span class="pb-icon-list__icon" aria-hidden="true">#', $html);
    $this->assertSame(2, $boxes, 'Two of the three lines have an icon; the third has none and prints no empty box.');
    $this->assertSame($boxes, $hidden, 'Every icon box carries aria-hidden="true".');
    $this->assertStringContainsString('material-symbols-outlined">home<', $html, 'The default style is outlined.');
    $this->assertStringContainsString('material-symbols-rounded">call<', $html, 'A line keeps its own style.');
  }

  /**
   * A linked line is one link, named by its words and not by its icon.
   */
  public function testLinkedLineIsNamedByItsWords(): void {
    [$html] = $this->renderParagraph($this->buildList());

    $this->assertSame(1, preg_match_all('#<a\b#', $html), 'Only the one line with a link prints an anchor.');
    $this->assertSame(1, preg_match('#<a\b([^>]*)>(.*?)</a>#s', $html, $m));
    $this->assertStringContainsString('href="' . self::LINK . '"', $m[1]);
    // Take the aria-hidden icon box out, as a screen reader does.
    $inner = (string) preg_replace('#<span class="pb-icon-list__icon" aria-hidden="true">.*?</span></span>#s', '', $m[2]);
    $this->assertSame('Call us', trim((string) preg_replace('#\s+#', ' ', strip_tags($inner))), 'The accessible name is the visible words.');
    // The anchor wraps the icon too, so the whole line is one target.
    $this->assertStringContainsString('pb-icon-list__icon', $m[2]);
  }

  /**
   * The words of a line print once, escaped.
   */
  public function testLineWordsAreEscaped(): void {
    $item = Paragraph::create([
      'type' => 'icon_list_item_bundle',
      'pb_content_title' => 'Tom & <b>Jerry</b>',
    ]);
    $item->save();
    $list = Paragraph::create(['type' => 'icon_list_bundle', 'pb_icon_list_body' => [$item]]);
    $list->save();
    [$html] = $this->renderParagraph($list);
    $this->assertStringNotContainsString('<b>Jerry</b>', $html);
    $this->assertStringContainsString('Tom &amp; &lt;b&gt;Jerry&lt;/b&gt;', $html);
  }

  /**
   * The icon module's JavaScript library is never attached; its CSS is.
   */
  public function testTheIconScriptLibraryIsNeverAttached(): void {
    [, $libraries] = $this->renderParagraph($this->buildList());

    $this->assertNotContains('paragraph_bundle_icon/paragraph-bundle-icon', $libraries, 'The fade-in JavaScript library stays off.');
    $this->assertContains('paragraph_bundle_icon/paragraph-bundle-icon-outlined', $libraries, 'The outlined font CSS is attached for the default style.');
    $this->assertContains('paragraph_bundle_icon/paragraph-bundle-icon-rounded', $libraries, 'The rounded font CSS is attached for the rounded line.');
    $this->assertNotContains('paragraph_bundle_icon/paragraph-bundle-icon-sharp', $libraries, 'A style no line uses is not attached.');
    $this->assertContains('paragraph_bundle_icon_list/paragraph-bundle-icon-list', $libraries, 'The list stylesheet is attached.');

    foreach ($libraries as $library) {
      // Any library of this feature carries no script: ask the definition.
      if (!str_starts_with($library, 'paragraph_bundle_icon_list/')) {
        continue;
      }
      [$extension, $name] = explode('/', $library, 2);
      $definition = $this->container->get('library.discovery')->getLibraryByName($extension, $name);
      $this->assertArrayNotHasKey('js', $definition, sprintf('%s has no JavaScript.', $library));
    }
  }

  /**
   * The size and gap classes follow the stored keys, and default as shipped.
   */
  public function testSizeAndGapBecomeClasses(): void {
    [$html] = $this->renderParagraph($this->buildList());
    $this->assertMatchesRegularExpression('#class="[^"]*\bpb-icon-list--size-em1\b[^"]*"#', $html, 'The default size class.');
    $this->assertMatchesRegularExpression('#class="[^"]*\bpb-icon-list--gap-em0-5\b[^"]*"#', $html, 'The default gap class.');

    [$html] = $this->renderParagraph($this->buildList([
      'pb_display_icon_list_size' => 'px16',
      'pb_display_icon_list_gap' => 'em0_25',
    ]));
    $this->assertMatchesRegularExpression('#class="[^"]*\bpb-icon-list--size-px16\b[^"]*"#', $html);
    $this->assertMatchesRegularExpression('#class="[^"]*\bpb-icon-list--gap-em0-25\b[^"]*"#', $html, 'An underscore in the key becomes a hyphen.');
    $this->assertStringNotContainsString('pb-icon-list--size-em1 ', $html, 'Only the chosen size class prints.');
  }

  /**
   * An unknown stored size reaches nothing but a class attribute.
   *
   * Widget validation does not run for config import, migration or JSON:API,
   * so the database can hold what the form would refuse. The value must come
   * out as a harmless class name, never as markup, and never into CSS.
   */
  public function testUnknownStoredSizeOnlyBecomesClassName(): void {
    $hostile = '"><script>alert(1)</script> style="x:y';
    [$html] = $this->renderParagraph($this->buildList(['pb_display_icon_list_size' => $hostile]));

    $this->assertStringNotContainsString('<script', $html);
    $this->assertStringNotContainsString('alert(1)', $html);
    $this->assertStringNotContainsString('style="x:y', $html);
    $this->assertMatchesRegularExpression('#class="[^"]*\bpb-icon-list--size-[a-z0-9-]*\b[^"]*"#i', $html, 'It is still only a class.');
    $this->assertSame(1, preg_match_all('#<ul\b#', $html), 'The list markup is intact.');
  }

}
