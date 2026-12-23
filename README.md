# modreel

A Claude Code skill that directs cinematic videos inside the real Minecraft, in the feeling you choose: epic, tense, sad, calm, funny or any other. It makes mod trailers that also work as tutorials, vertical reels, clips of one feature, short films, mini series and thumbnails.

Everything is filmed in the real game. A dev-only Fabric source set runs Minecraft at a fixed timestep, so an external camera moves smoothly while player actors and directed mobs play the scene with shaders on. A script then cuts the takes and adds captions in several languages, the game's own sounds, and music: composed for that video with note blocks, or a file of yours, or none.

## Commands

```
/modreel:setup              add the film studio to a repo
/modreel:plan [video]       story, shot list and captions for you to approve
/modreel:trailer            the full video of a mod, 60 to 120 s
/modreel:reel [idea]        vertical 9:16 for TikTok, Reels and Shorts
/modreel:feature <name>     a horizontal clip of one feature
/modreel:episode [premise]  a short film, or an episode of a mini series
/modreel:film <shots>       film or refilm single shots
/modreel:edit <change>      recut, captions, music, with no filming
/modreel:thumbnail          a thumbnail per language
/modreel:publish            titles, descriptions, tags and mod page text
```

Say the feeling you want: `/modreel:trailer epic, about the dragon`. If you do not, it asks. You can also use your own words with `/modreel`.

## Install

Clone it into your skills folder:

```
git clone https://github.com/facusora01/modreel ~/.claude/skills/modreel
```

Claude Code loads the folder as a plugin, which gives the commands their `modreel:` prefix. Restart Claude Code after you clone it.

Needs Node 18+, ffmpeg, JDK 17 and a graphics card that runs shaders. The mod needs a Fabric module for Minecraft 1.20.1. A series with no mod uses an empty Fabric project.

## What is inside

- `SKILL.md`: the rules and the production loop. `skills/`: one file per command. `references/`: how to write, direct, cut and publish.
- `studio/`: the Minecraft engine (camera, actors, puppets, recorder) and templates.
- `scripts/`: setup, filming, contact sheets, editing, music, thumbnails.
- `examples/babyneeds/`: the storyboard, set and edit of a finished two-minute video.

Sodium, Iris and the shader pack are downloaded from Modrinth on the first run. Minecraft sounds and fonts are read from your own installation. None of them are in this repo.

## License

MIT. Minecraft, the mods and the shaders belong to their owners.
