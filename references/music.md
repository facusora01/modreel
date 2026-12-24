# Music

There are no ready-made tunes. Settle the music in the plan, and ask the user which one they want:

1. **Composed for this video.** The user describes it, and you write a score for Minecraft's note blocks. It sounds like the game, and it brings no copyright claims.
2. **A file of the user**, in `Modreel/input/music`. Ask them to confirm that they have the rights for the site where the video goes. Never look for a song yourself, and never use Minecraft's soundtrack without that confirmation.
3. **None.** The user adds it in postproduction. Leave `music` empty: the render also writes `<name>-audio.wav`, with only the game's sounds.

If the user has already said it, do not ask again. If they want an orchestra or a singer, say that note blocks cannot do it and offer option 2.

## Compose

Write the score in the edit file. A series can share one file: `"scores": "series-scores.json"`.

```json
"scores": {
  "chase": {
    "bpm": [70, 140], "volume": [0.3, 1], "loop": false,
    "tracks": [
      {"inst": "harp", "notes": "A3:.5 C4:.5 E4:1 r:1 D4+F4:1 | E4:4", "v": 0.8, "repeat": 4},
      {"inst": "bass", "notes": "A2:2 E2:2", "v": 0.7, "repeat": 8},
      {"inst": "bd", "notes": "x:1 r:1", "v": 0.5, "from": 16, "repeat": 8}
    ]
  }
},
"music": [
  {"score": "chase", "from": "start", "to": "reveal", "gain": 0.5, "fadeOut": 0.03},
  {"file": "music/song.mp3", "start": 12.5, "from": "reveal", "to": "end", "gain": 0.5}
]
```

| Key | Means |
|---|---|
| `bpm`, `volume` | a number, or `[start, end]` to change over the score |
| `beats` | beats in a bar, 4 if missing |
| `loop` | repeats until `to`, unless it is `false`. A file plays once unless `"loop": true` |
| `notes` | `note:beats`. `+` makes a chord, `r` rests, `x` is a drum hit, the bar line is only for reading |
| `v`, `cut`, `repeat`, `from`, `tr` | loudness 0 to 1, seconds until the note stops, times the phrase repeats, first beat, semitones up or down |

| Instruments | Lowest to highest note | Good for |
|---|---|---|
| `bass`, `bassattack`, `didg` | F#0 to F#4 | roots, drones, menace |
| `guitar` | F#1 to F#5 | chords, warmth |
| `harp`, `pling`, `banjo`, `iron` | F#2 to F#6 | melody; `iron` is cold and `banjo` is rustic |
| `flute` | F#3 to F#7 | a lonely or tender melody |
| `bell`, `xylo` | F#4 to F#8 | sparkle, mystery, a heartbeat of light |
| `bd`, `snare`, `hat` | no pitch, use `x` | pulse |

One octave from the edges sounds best. At the edges the sample is stretched.

From feeling to notes. A start, not a law:

| Feeling | Tempo | Notes |
|---|---|---|
| Epic | 90 to 120 | Minor that turns major at the climax. Few long notes first, then a layer more every 4 bars |
| Tense | 50 to 70, or rising | A drone, one short figure, semitones (E F E), long rests |
| Sad | 50 to 65 | Minor, broken chords, a melody that falls by step |
| Calm, wonder | 60 to 80 | Major sevenths, three beats in a bar, much air |
| Adventure | 110 to 140 | A steady pulse, jumps of a fourth or a fifth |
| Funny | 100 to 130 | Short notes, bass and chord in turns, a wrong note on purpose |

- Write a motif of 3 to 5 notes and vary it. That is what the viewer remembers. In a series, give a character their own motif.
- Three or four tracks are enough. Melody loudest, chords near half of it.
- Count from the picture: at 60 bpm a bar of 4 lasts 4 s. Choose the tempo so that the climax falls on the first beat of a bar.
- Do not copy a known tune. If the user asks for one, use it only when it is in the public domain.

## Let the user listen

You cannot hear it, so the user approves it before the final render:

`node <skill>/scripts/post.mjs --project <root> --edit Modreel/film/<file>.json --score chase`

It writes a wav with only that score, and it needs no takes. Send it with the plan. Ask what to change in plain words ("slower", "less happy", "no drums"), and change the notes yourself.

## In the cut

- The game's sounds stay in front. The music goes down on its own while they are loud.
- `"fadeOut": 0.03` is a dead stop. Use it where silence should hit: a reveal, a loss, a long look.
- Silence is a choice too. Leave a gap between two entries where the feeling needs it.
