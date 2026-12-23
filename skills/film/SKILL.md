---
name: film
description: Film or refilm single shots, then check their contact sheets.
argument-hint: "<shot,shot | all> [--vertical] [--draft]"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/SKILL.md` first: its rules and its production loop apply here. `<skill>` in every file means `${CLAUDE_PLUGIN_ROOT}`.

Arguments: $ARGUMENTS

# Film

Film the shots in the arguments and nothing else. With no arguments, list the shots of the storyboard and ask which.

```
node <skill>/scripts/film.mjs --project <root> shot1,shot2 [--draft] [--vertical]
```

- Film with `--vertical` if the shot belongs to a reel. Use `--draft` when the user asks for a test or when you have just changed the shot.
- If the user describes a change ("she enters later"), change the storyboard first. Read `<skill>/references/directing.md`, and `vertical.md` for a reel.
- Open every contact sheet with Read. If something is wrong, look it up in `<skill>/references/pitfalls.md`, fix it and film that shot again.
- A new take moves the sounds. If an edit file uses the shot, check the captions that land on a hit.

Finish with what each sheet shows and whether the cut needs a new render (`/modreel:edit`).
