# Storybook artwork, December 4, 2026

Nine WebP atlases contain 102 separately painted opening/ending scenes for all
51 stages. Two transparent 4×2 atlases contain the eight playable heroes in
ready/celebration poses. `storybook-v3-manifest.json` records the actual gutter
bounds, crop rectangles and source-pixel hashes. Images are embedded by
`tools/build25d.js`; no image service or external image URL is used at runtime.

Created with the built-in `image_gen.imagegen` tool. The complete prompts are in
`storybook-v3-prompts.json`. References were screenshots of the actual game rigs,
including every boss, the eight heroes, 621 and Shinnu. Canon details include
Shima's glasses, Nuko's flower and star robe, Guard8's cooking-pot helmet,
Wanden's eyepatch and Kuro's rectangular sword. The clear portraits use separate
poses and expressions. Pencil/watercolor textures and each environment's visual
identity are preserved in WebP at quality 89 (portraits 92, original resolution).
Original PNGs remain in the generation output and local QA source directory.

Each boss has one contextual proverb/idiom. Readings and short original meanings
appear on the clear page. Potentially confusing meanings were checked against
Kanji Pedia (Japan Kanji Aptitude Testing Foundation), Shogakukan's dictionary
via Kotobank, and Shueisha's Imidas:

- https://www.kanjipedia.jp/kotoba/0003515000
- https://kotobank.jp/word/袖振り合うも他生の縁-2057359
- https://imidas.jp/proverb/detail/X-02-C-02-5-0006.html

CPU tests exercise actual story/arrival controllers and Three.js joint matrices.
Browser QA decodes all nine live atlases and checks 102 distinct, nonblank pixel
crops. Browser screenshots verify 390×844 and 1024×768 CSS viewports. This does
not substitute for a physical iPhone/iPad touch or speaker check.
