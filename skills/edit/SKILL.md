---
name: edit
description: Recut a video (timing, captions, languages, music). No filming.
argument-hint: "[video name] <what to change>"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/SKILL.md` first: its rules and its production loop apply here. `<skill>` in every file means `${CLAUDE_PLUGIN_ROOT}`.

Arguments: $ARGUMENTS

# Edit

Change the cut with the takes that exist. Read `<skill>/references/editing.md`, and `music.md`, `voices.md`, `look.md` or `type.md` if that is what changes.

1. Find the edit file of the video (see "Files of a video" in the root SKILL.md). If there are several and the user named none, ask which.
2. Make the change in that file only.
3. Render a preview, make its sheet at 1 frame per second, and open it with Read.
4. Send the preview. Render the final when the user likes it, or when they asked for the final directly.

If the change needs a picture that no take has, say which shot must be filmed again and stop. That is `/modreel:film`.
