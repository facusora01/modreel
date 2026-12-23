# Type: the lettering of captions and thumbnails

Captions use the Minecraft font, white with gold words. That is the default, and it fits almost every video. The user can change it, and it always stays pixel text: a font file is drawn small and cut to hard pixels, so any font comes out 8-bit.

Put `type` in the edit file. Every key is optional:

```json
"type": {
  "font": "fonts/PressStart2P-Regular.ttf",
  "accent": "#ff7a3d",
  "title": { "caps": true, "bold": true },
  "lower": { "font": "minecraft", "box": "#00000080" }
}
```

| Key | Value |
|---|---|
| `font` | `minecraft` (default), `illager` (the runes of the game), or a `.ttf`/`.otf` file, relative to the edit file |
| `color`, `accent` | `"#rrggbb"`: the text, and the words between `*asterisks*` |
| `outline` | a color, or `false`. Titles, stamps and the end card have a dark one; `lower` has none |
| `shadow` | `false` takes away the shadow of text without outline |
| `box` | the panel behind `lower`: `"#rrggbbaa"`, the last two digits are the opacity, or `false` |
| `bold`, `italic`, `caps` | `true` or `false` |
| `spacing` | extra pixels between letters, -1 to 8 |
| `size` | height in pixels that a font file was drawn for. It is found automatically; set it only if letters look broken (try 8, 10, 12, 16) |
| `title`, `lower`, `stamp`, `end` | the same keys, for that caption style only |

All fonts are scaled to the same height of capitals. The thumbnail uses the `title` lettering of `tools/film/edit.json`; pass `--edit` for another video.

## Choose with the user

Do not describe fonts with words: draw them on a frame of the video.

```
node <skill>/scripts/post.mjs --project <root> --specimen options.json --shot <name> --t 2 --out <root>/run-film/type.png
```

`options.json` holds one `type` per name: `{"as it is": {}, "arcade": {"font": "fonts/PressStart2P-Regular.ttf"}}`. Offer three or four options that fit the feeling, with "as it is" first.

## Fonts

Font files go in `tools/film/fonts`. These are free (SIL Open Font License) and are pixel fonts. Get them from `https://github.com/google/fonts/tree/main/ofl/<folder>`:

| Font | Folder | Character |
|---|---|---|
| Press Start 2P | `pressstart2p` | Arcade, wide and heavy. Titles |
| Silkscreen | `silkscreen` | Clean capitals. Titles, short labels |
| Jersey 10 | `jersey10` | Sports shirt, heavy. Titles, stamps |
| Pixelify Sans | `pixelifysans` | Round and friendly. Captions too |
| VT323 | `vt323` | Computer terminal, narrow. Captions too |

For another font, check that its licence allows video. Do not put a font in a public repo if its licence does not allow it.

## Rules

- The text must be read in the time it is on screen, on a phone. If a font slows reading, use it in `title` only and keep `minecraft` in `lower`.
- `illager` cannot be read: it is decoration. Give the meaning in another caption.
- At most two fonts and one accent color in a video. In a series, keep the same `type` in every episode.
- Check the letters of every language in the preview. If a font lacks one, the render says which: 8 pixel fonts borrow it from Minecraft, others stop.
- The text inside the game (names, menus, signs) belongs to the game and does not change.
