---
name: publish
description: Write titles, descriptions, tags and mod page text for a finished video.
argument-hint: "[video name]"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/SKILL.md` first: its rules and its production loop apply here. `<skill>` in every file means `${CLAUDE_PLUGIN_ROOT}`.

Arguments: $ARGUMENTS

# Publish

Follow the parts "Video texts", "Mod pages" and "Permission" of `<skill>/references/publishing.md`. For a reel use "Reel texts" there, and for a short film or a series "Episode texts".

Write the texts to files, one per language, next to the video. Uploading or changing a public page needs the user's yes for that video and that site.
