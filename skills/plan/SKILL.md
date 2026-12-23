---
name: plan
description: Write the script of a video for approval, with no filming.
argument-hint: "[trailer | reel | feature | episode | series] [idea and feeling]"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/SKILL.md` first: its rules and its production loop apply here. `<skill>` in every file means `${CLAUDE_PLUGIN_ROOT}`.

Arguments: $ARGUMENTS

# Plan

Write the script of one video and stop. No filming, no storyboard code, no cut.

1. Pick the video from the first argument: `trailer` (the default), `reel`, `feature`, `episode` or `series`.
2. Settle the feeling (rule 1 of the root SKILL.md). Ask before you write if the user has not said it.
3. Learn the material. For a mod: README, changelog, config, language file, then the code of the features you may show. For a series: `series.md` and the plans of the earlier episodes.
4. Read `<skill>/references/story.md`. For a reel, read `vertical.md` too. For a funny video, read `comedy.md` too.
5. Write the plan file named in "Files of a video" in the root SKILL.md, with the content listed under "The plan file" in story.md. `series` writes `series.md`: the characters, the places, the look, and one line per episode.
6. Settle the music as `<skill>/references/music.md` says. For a composed one, write the score in the edit file of the video (the only part of it you write now) and render it with `--score`.
7. Show the plan in the chat: the feeling, the story, the table, the total length, and the wav of the score if there is one. Ask for approval or changes.

When the user approves, change the first line to `Status: approved`, and name the command that films it. Only the user's answer approves a plan.
