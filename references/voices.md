# Voices

The skill does not make voices. The user brings the audio files: recorded, or made with any tool they like. With no files, dialogue stays as text.

1. **Write the lines in the plan**, numbered, one file each: `ana-01`, `ana-02`. Give the user that list with who speaks, the feeling of each line, and its length in the picture.
2. The files go in `Modreel/input/voices/`. Any format that ffmpeg reads works. Ask the user to confirm that they may use the voice, if it is another person's or a copy of one.
3. **Put each line on its caption** in the edit file:

```json
{"clip": "door", "t": 1.2, "style": "lower", "en": "*Ana:* It was open.", "voice": "voices/ana-01.wav"},
{"clip": "road", "t": 0.5, "voice": {"en": "voices/n-01-en.wav", "es": "voices/n-01-es.wav"}}
```

| Key | Means |
|---|---|
| `voice` | the file, from the folder of the edit file; or one file per language |
| `d` | leave it out: the caption stays as long as the voice, plus 0.3 s |
| `voiceGain`, `voicePan` | loudness (1), side from -1 to 1 (0) |

A caption with a voice and no text is a narrator that nobody sees on screen. Prefer text too, because many people watch without sound.

The render brings all voices to the same loudness, and lowers the music and the game while someone speaks. It warns when two voices overlap or one runs past the end.

## Make the picture fit the voice

- Get the voices **before** you film, and measure them with `ffprobe`. A shot with a line lasts the line plus 1 s.
- The face of the speaker is in frame, or the listener's reaction is. Blocks do not move their lips: let the speaker turn the head to the other one as the line begins, and hold still.
- Leave 0.3 to 0.6 s between two lines, and more after a line that hurts.
- If each language has its own file, the shot must fit the longest one.
- You cannot hear. Check start and length with numbers, and ask the user to listen to the preview.
