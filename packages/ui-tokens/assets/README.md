# Icon source

`Ploomi.icon` is the editable source for the Apple app icon. Open it in Apple's Icon Composer with
Xcode 26 or newer. The foreground is Ploo, rendered from the vector source in
`scripts/ploo-art.ts` by `pnpm --filter @ploomi/ui-tokens render:ploo`, centered on the system
dark background.

The desktop and mobile apps ship as ready-made downloads, so this repository keeps only the web
exports. Favicons and web install icons use the flat mark and are committed as they are.

## Alternate app icons

`app-icons/` holds the 512-pixel opaque squares people can pick as the app's icon in settings,
named by their id in `APP_ICONS` (`packages/contracts/src/clients/app-icons.ts`). The default is
Ploo on the dark plate. Run `pnpm --filter @ploomi/ui-tokens export:app-icons` after adding or
changing one: it writes the web picker thumbnails.

## Animated vector avatars

Every bot without a photo wears one of two mascots, Ploo or Pip, drawn from SVG paths and
gradients: Ploo from `logo-avatar-art.ts` and Pip from `pip-avatar-art.ts` in
`packages/core/src/avatars`. Both share one plate, one set of task cues and the motion tracks in
`logo-avatar-motion.ts`, which web CSS mirrors and native samples. No raster body is embedded or
loaded by either renderer.

## Brand kit

`brand/` holds the logo, wordmark, mark and Ploo in every variant as SVG and PNG, rendered by
`render:ploo`. Run `render:ploo`, then `export:app-icons`, after changing the art.
Pip's brand renders (`pip.svg`, `pip-icon.svg` and `pip-*.png`) come from `scripts/pip-art.ts`
through `render:pip`. Pip is original Ploomi artwork, also released under the MIT license.
