# Editing: cuts, captions, sound

`Modreel/film/edit.json` is the whole edit. `post.mjs` reads it, so recutting never needs refilming.

```json
{
  "name": "mymod-trailer", "langs": ["en", "es"], "fadeIn": 0.6, "fadeOut": 0.8,
  "clips": [
    {"shot": "open", "in": 0, "out": 5.8},
    {"shot": "graze", "in": 0, "out": 48, "speed": 6},
    {"shot": "wallow", "in": 0.2, "out": 8.2, "transition": {"type": "fadeblack", "d": 0.6}}
  ],
  "captions": [
    {"clip": "open", "t": 1.0, "d": 4.3, "style": "title", "en": "*MyMod*", "es": "*MyMod*", "sub": {"en": "One line of promise", "es": "Una promesa"}},
    {"clip": "graze", "t": 0.3, "d": 3.4, "style": "lower", "en": "Mom needs *grass* to make milk", "es": "..."},
    {"clip": "charge", "t": 3.5, "d": 2.3, "style": "stamp", "y": 0.2, "en": "*BAD IDEA*", "es": "..."}
  ],
  "music": [
    {"score": "village", "from": "start", "to": "species", "gain": 0.4, "fadeOut": 1.2},
    {"score": "chase", "from": "wallow", "to": "stare", "gain": 0.6, "fadeOut": 0.03}
  ]
}
```

`"format": "vertical"` makes a 1080x1920 video from the vertical takes ([vertical.md](vertical.md)). Without it the video is 1920x1080.

`in`, `out`: seconds of the take. Caption `t`, `d`: seconds from the start of the clip, after `speed`. A shot can appear twice (victim, culprit, victim again).

```
node <skill>/scripts/post.mjs --project <root>                     final, all languages
node <skill>/scripts/post.mjs --project <root> --preview --lang en  quick 720p cut
node <skill>/scripts/post.mjs --project <root> --edit Modreel/film/<name>.json   another video
node <skill>/scripts/post.mjs --project <root> --gif <shot> <in> <out> name.gif
```

A GIF runs at 33 fps and shrinks until it is under 2 MB. Keep it to 2 or 3 s. Finished files go to `<root>/Modreel/output`, previews and single scores to `<root>/Modreel/output/preview`. Everything else stays in `Modreel/run-film`.

## Rhythm

The feeling sets the pace ([story.md](story.md)). These numbers are for a mod trailer:

- Lessons 5 to 9 s each. Cut when the idea is understood, not when the action is over.
- Hard cuts inside a part. One fade to black between the lessons and the climax tells the viewer that the story starts.
- The climax breathes: shots of 7 to 10 s, then short ones (5, 3.5, 2) around its strongest moment.
- Aim for 60 to 120 s for a trailer. If a shot teaches nothing and adds nothing to the feeling, cut it.

## Captions

| Style | Use |
|---|---|
| `title` | The opening, or the title of an episode |
| `lower` | Every lesson, dialogue, narrator. `y` moves it, for example to show the mod's own message at the top |
| `stamp` | An impact or a punchline, in fast or funny videos only. Lands on the impact, or 0.1 to 0.2 s after it |
| `end` | The end card |

Hold a caption for at least 1 s plus 0.3 s per word. Leave 0.3 s between two. Do not cover the action or the feet.

**The user's own sound effects** are in `Modreel/input/sounds`: `"extraSounds": [{"clip": "open", "t": 1.2, "file": "sounds/door.wav", "volume": 0.8}]`. `t` is seconds from the start of the clip. A game sound works too: `"file": "minecraft:mob/pig/say1"`.

**Time impacts from the data.** Each take writes `<shot>.sounds.json` with the second of each sound. Find the hit (`entity.player.hurt`) and put the stamp there. It moves a little each time you film, so check it again after the last take.

Voices go on the captions: [voices.md](voices.md). Color and black bars: [look.md](look.md). Another font or color for the text: [type.md](type.md).

## Sound

- The game's own sounds come from the sound log, with position and distance. They sell the reality, so keep them louder than the music.
- `"levels": {"entity.lightning_bolt": 0.3, "weather.rain": 1.5}` turns single sounds down or up, by the start of the event name in the sound log. Turn thunder down: it is so loud that the rest of the video sounds silent. `mute` takes sounds away.
- Slow motion: `speed` 0.5 at the lowest, or it shows fewer than 30 pictures per second. The render refuses less.
- `speed` clips drop their sounds. That is right: a fast herd is noise.
- Music is composed for the video, comes from a file of the user, or is left out: [music.md](music.md).
- Final loudness near -15 LUFS. The script does it.

## Check the cut

Make a sheet at 1 frame per second and read it as a viewer: is there any second with nobody in frame? Can you read each caption at the size of a phone? Is the subject where the caption says? Does the climax have its plant before it? Does each part give the feeling in the plan?
