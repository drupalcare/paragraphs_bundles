# Icon list: accessibility (WCAG / ARIA)

> **Private class:** `pb-icon-list`, `pb-icon-list-item`
> **Status:** markup only; screen-reader check by Mona pending
> **Parent playbook:**
[`PB-V2-ACCESSIBILITY-PLAYBOOK.md`](../../docs/PB-V2-ACCESSIBILITY-PLAYBOOK.md)

## Widget pattern

- **Pattern:** static
- **Interactive:** linked lines only (native links)

## ARIA roles and attributes

- Icons: `aria-hidden="true"` on the icon box.
- The list `<ul>` carries `role="list"`, so VoiceOver keeps list semantics
  with `list-style: none`. Not a `<nav>`; `<address>` only when the editor marks
  the list as contact details.
- Pending: confirm in Safari with VoiceOver.
- Content rule: the icon is hidden from screen readers, so the words must say
  what the line is, for example "Phone: 555-0100" (WCAG 1.1.1, 1.3.1).
- Each linked row has a minimum block size of 24px (WCAG 2.5.8).

## Implementation files

- **Twig:** `templates/paragraph--icon-list-bundle.html.twig`,
  `templates/paragraph--icon-list-item-bundle.html.twig`,
  `templates/field--paragraph--pb-icon-list-body--icon-list-bundle.html.twig`
- **JavaScript:** none

## Keyboard

- Tab reaches each linked line in DOM order; unlinked lines are plain text.
- Visible focus ring on the link row (`:focus-visible`).

## Screen reader

- Each line is one list item; a linked line's accessible name is its visible
  words (the icon is hidden).
- The list title (when set) is a heading before the list, outside `<address>`.

## Testing checklist

- [ ] Keyboard-only: reach every linked line
- [ ] Screen reader announces "list, N items" and the words, not the icon name
- [ ] No icon ligature text is read aloud (Material Symbols)
- [ ] Contrast of text, link and hover colours at AA on the chosen background
