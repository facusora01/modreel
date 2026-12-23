---
name: episode
description: Make a short film or an episode of a mini series, in the feeling you choose.
argument-hint: "[series and number, or premise]"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/SKILL.md` first: its rules and its production loop apply here. `<skill>` in every file means `${CLAUDE_PLUGIN_ROOT}`.

Arguments: $ARGUMENTS

# Episode

A story of 1 to 5 minutes, 1920x1080 unless the user wants it vertical (then read `vertical.md` too). It can stand alone or belong to a series.

Read `story.md`, `directing.md` and `editing.md` in `<skill>/references`, and `comedy.md` only if the feeling is funny.

1. Find `tools/film/series.md`. If it is there, read it and the plan of the last episode, and take the next number unless the arguments give one.
2. If it is missing, ask whether this is one short film or the start of a series. For a series, write `series.md` first and get the user's approval, because every later episode depends on it.
3. Follow "How to make a video" in the root SKILL.md. The plan of an episode always waits for approval.
4. After the final render, update `series.md`: what happened, how characters and places changed, what is still open.
