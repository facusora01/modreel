# modreel

A Claude Code skill that makes comic in-game videos for Minecraft mods: trailers that also work as tutorials, short clips of one feature, and thumbnails.

Everything is filmed in the real game. A dev-only Fabric source set runs Minecraft at a fixed timestep, so an external camera moves smoothly while player actors and directed mobs play the scene with shaders on. A script then cuts the takes and adds captions in several languages, the game's own sounds and note block music.

## Commands

```
/modreel setup              add the film studio to a mod's repo
/modreel script             gag, shot list and captions, no filming
/modreel trailer            the full video
/modreel feature <name>     a short clip of one feature
/modreel thumbnail          a thumbnail per language
/modreel publish            titles, descriptions, tags and mod page text
```

## Install

Clone it into your skills folder:

```
git clone https://github.com/facusora01/modreel ~/.claude/skills/modreel
```

Needs Node 18+, ffmpeg, JDK 17 and a graphics card that runs shaders. The mod needs a Fabric module for Minecraft 1.20.1.

## What is inside

- `SKILL.md` and `references/`: how to write, direct, cut and publish.
- `studio/`: the Minecraft engine (camera, actors, puppets, recorder) and templates.
- `scripts/`: setup, filming, contact sheets, editing, music, thumbnails.
- `examples/babyneeds/`: the storyboard, set and edit of a finished two-minute video.

Sodium, Iris and the shader pack are downloaded from Modrinth on the first run. Minecraft sounds and fonts are read from your own installation. None of them are in this repo.
