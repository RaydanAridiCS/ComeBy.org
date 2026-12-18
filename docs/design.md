# Design

The app is the plain frame; the invites are the show. Flat colour, solid edges and big type around ten themes that are allowed to be loud.

## Rules

- **Colour:** cobalt and ink. Whole areas of solid colour (`bg-block`, or `bg-ink`, which is dark in both modes) instead of tints and glows. Green, yellow and red mean going, maybe and can't go, or a warning; they are never decoration. No orange, purple, violet or indigo in the app.
- **Type:** Bricolage Grotesque for headings (the `heading` utility: heavy and tight), Geist for everything else. `text-display` is for the one biggest line on a public page.
- **Edges:** cards have a border and no shadow. Fields and outline buttons have a darker border that passes 3:1 on its own.
- **One shadow,** `shadow-float`, for things that float over the page: menus, dialogs, sheets, toasts.
- **Never in the app:** gradients, glows, blur, grain, floating decoration, small capital labels above headings. `tests/unit/design-rules.test.ts` fails when one comes back. Invite themes may use all of them.

## Light and dark

Every colour is a variable in `src/app/globals.css`, declared once for light and once for dark. Components use the variables and never a `dark:` variant, so there is one place to change a colour.

- The `brand` scale is for text and tints: 50 is the softest tint and 950 the strongest ink *against the page*, in both modes. Filled areas use `primary` (buttons) or `block` (large areas, the same in both modes).
- The app is light until the person picks Dark, or Device to follow their device, in the user menu, in Settings or in the site footer. The choice is kept in the browser's local storage (`comeby:appearance`) and nowhere else. The offline page can't read it and is always light.
- A small script in `<head>` sets `data-theme="dark"` on `<html>` before the first paint (`src/lib/color-mode.ts`), so nothing flashes while the static page loads.
- **Invites never change with it.** `.invite-page` goes back to the light values, so a preview inside a dark dashboard is what guests will see. On the invite itself `InviteAppearance` also keeps dialogs light.

`pnpm run check:contrast` reads both blocks from `globals.css` and checks text, buttons, field edges and focus rings, then the themes.

## Adding a colour

Add it to both blocks in `globals.css`, map it under `@theme inline`, and add the pairs it is used in to `scripts/check-theme-contrast.ts`.
