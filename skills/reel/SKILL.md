---
name: reel
description: Make a vertical 9:16 reel for TikTok, Reels and Shorts, 10 to 30 s.
argument-hint: "[idea and feeling]"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/SKILL.md` first: its rules and its production loop apply here. `<skill>` in every file means `${CLAUDE_PLUGIN_ROOT}`.

Arguments: $ARGUMENTS

# Reel

One idea and one strong feeling, 10 to 30 s, 1080x1920, filmed vertically in the game.

Read `vertical.md`, `story.md`, `directing.md` and `editing.md` in `<skill>/references`, and `comedy.md` only if the feeling is funny. Where they disagree, `vertical.md` wins. Then follow "How to make a video" in the root SKILL.md, with `--vertical` on every `film.mjs` call and `"format": "vertical"` in the edit file.

With no idea in the arguments, put the strongest one for the feeling in the plan, and say why in one line.
