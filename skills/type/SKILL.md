---
name: type
description: Change the lettering of captions and thumbnails: font, colors, outline, box. Always 8-bit.
argument-hint: "[video name] [style, font or color]"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/SKILL.md` first: its rules and its production loop apply here. `<skill>` in every file means `${CLAUDE_PLUGIN_ROOT}`.

Arguments: $ARGUMENTS

# Type

Nothing is filmed. Read `<skill>/references/type.md`.

1. Find the edit file of the video (see "Files of a video" in the root SKILL.md). If there are several and the user named none, ask which.
2. If the user named an exact font or color, use it. Otherwise draw three or four options with `--specimen` on a frame of a take, open the image with Read, and show it to the user.
3. Write the chosen `type` in the edit file.
4. Render a preview and check every caption in every language. Make the thumbnails again if the video has them.
