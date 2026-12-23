---
name: feature
description: Make a horizontal clip of one feature, 8 to 25 s.
argument-hint: "<feature name>"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/SKILL.md` first: its rules and its production loop apply here. `<skill>` in every file means `${CLAUDE_PLUGIN_ROOT}`.

Arguments: $ARGUMENTS

# Feature

One feature, 8 to 25 s, 1920x1080, for a mod page, a README or a post. For a phone feed use `/modreel:reel`.

Read `story.md` (the parts "Start with the feeling" and "A feature clip"), `directing.md` and `editing.md` in `<skill>/references`. Then follow "How to make a video" in the root SKILL.md. With no feature in the arguments, list the ones that can be seen on screen and ask which.

If the mod page needs a GIF, make it with `post.mjs --gif`.
