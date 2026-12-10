# Paragraph Bundle Icon List

A plain list of lines, each with an optional icon, its words and an optional
link. Built for groups of lines that are not navigation, such as the contact
details in a footer (address, opening hours, phone, email). A menu would put
them in a `<nav>` landmark; this list never does.

Two paragraph types:

- `icon_list_bundle`: the list. Optional title, the lines, a "Contact details"
  switch that wraps the list in `<address>`, an icon size, a gap between icon
  and words, and the usual Display tab colours, spacing and CSS classes.
- `icon_list_item_bundle`: one line. Words (required), optional link, and an
  icon from any one source: an uploaded image, a theme SVG, or a Material
  Symbol (name and style per line).

## Dependencies

- `paragraphs_bundles` (parent) and `paragraph_bundle_icon` (icon fields,
  Material Symbols, and the icon subset)
- Core `image`, `link`, `options`
- `paragraphs`, `entity_reference_revisions`, `field_group`, `link_attributes`

## Enable

```bash
drush en paragraph_bundle_icon_list -y
drush cr
```

Enabling restores a missing icon, title or link field storage that this module
reuses (for example after a site deleted the icon fields); storages that exist
are never changed, and no existing bundle's config or data is touched.

## Size and gap

Size: `1em` (default, follows the text), `1.25em`, `1.5em`, `16px`, `20px`,
`24px`. Gap: `0.25em`, `0.5em` (default), `0.75em`, `4px`, `8px`, `12px`.
Choose `16px` to match a 16px menu icon beside the list. The choices are a
fixed list; each becomes a class name, and `css/paragraph-bundle-icon-list.css`
maps the class to the value. No stored text reaches CSS.

## Markup

- One `<ul>` with one `<li>` per line; `<address>` around the list only when
  "Contact details" is on. The list title stays outside `<address>`.
- Icons are decorative: `aria-hidden="true"` on the icon box.
  A linked line is one `<a>` around icon and words, so its name is the words.
- Because the icon is hidden from screen readers, the words must say what
  the line is, for example "Phone: 555-0100".
- No JavaScript. Only the CSS-only Material Symbols library is attached.

## Display colours

Colour fields on the list use the shared Paragraphs Bundles dynamic CSS, like
every other bundle (`#pb-icon-list-{id} > .pb-ui-inner`).

## Material Symbols subset

When the icon module's subset setting is on, each line's icon joins the subset
and saving or deleting a line refreshes it (`PbiEntityHook` acts on any
paragraph that has the icon name field).
