# Setup

Needs: Node 18 or newer, ffmpeg 7 or newer on the path, the JDK of the Minecraft version (17, 21 or 25), a mod on Fabric, NeoForge or Forge, and a graphics card that runs shaders. It opens a real game window while filming.

```
node <skill>/scripts/setup.mjs --project <repo root> --langs en,es
node <skill>/scripts/film.mjs --project <repo root> all --draft
```

`setup` finds the loader and the version, and installs the engine for them. If it says that there is no port, make it: [versions.md](versions.md).

`setup` is safe to run again: it refreshes the engine and never touches the storyboard or the edit. It adds one folder, `Modreel`, at the root of the project:

- `Modreel/src/java/modreel/studio`: the engine. Do not edit it there, edit it in this skill and run setup again.
- `Modreel/src/java/<mod package>/film/Storyboard.java`: the mod's shots. Yours. The package is the one of the mod's main class.
- `Modreel/film/edit.json`: the edit. Yours.
- `Modreel/film/film.gradle`: the `film` source set and the `runFilm` task. No published jar contains any of it: check that once with `unzip -l`.
- `Modreel/.gitignore`: it ignores `run-film` and `output`. `run-film` holds the world, the shaders and the takes; `output` holds only what is finished: videos, GIFs and thumbnails, with the previews apart in `output/preview`.

The only thing outside `Modreel` is a short block at the end of the module's `build.gradle`. The project's `.gitignore` is not touched. In a multi-loader repo the sources are in `Modreel/src/<module>/`, such as `Modreel/src/fabric/`.

On a project of the old layout (`tools/film`), setup moves it to `Modreel`, with the storyboard, the edits, the input files and the takes. If a folder is in both places, it leaves the old one and says so.

Both layouts work: a mod with `src/main` at the root, and a multi-loader repo with `fabric/`, `neoforge/` or `forge/` modules. It takes them in that order; `--module` picks one. A repo holds the studio for one module at a time: to change, run setup with the other. The build plugin must be Fabric Loom, ModDevGradle (also its legacyforge plugin) or ForgeGradle 6. `build.gradle.kts` is not supported. NeoForge 26.4.1 needs ModDevGradle 2.0.150 or newer (2.0.146 cannot build Minecraft).

`film.mjs` leaves each take in `Modreel/run-film/film/<shot>.mp4`, its contact sheet in `<shot>.sheet.png`, and the full log in `Modreel/run-film/film.log`. Read the log when a take is missing. `<shot>.take.json` records which source the take was made from: `all` compares it to skip the takes that are still good.

The first run downloads the shader mods of that version (Sodium and Iris, or Embeddium and Oculus) and Complementary Reimagined from Modrinth into `Modreel/run-film`. They are not redistributed.

**The user's files go in `Modreel/input/`**: `skins`, `voices`, `music`, `sounds` and `fonts`, which setup creates. The edit names them from there, as in `voices/ana-01.wav`. Look in that folder before you write a plan, and use what is there. Tell the user to leave their files there, never in `Modreel/film`. If the mod's repo is public, warn them that Git commits the folder.

Three places, never mixed: `Modreel/input/` is the user's, `Modreel/output/` is finished, `Modreel/run-film/` and `Modreel/film/` are work.

## Wire the mod in

1. The default `origin()` is a flat meadow that works with the default seed. To film somewhere else, run the film task with `-Pscan`, pick a spot and put it there.
2. Fill the three hooks in `Storyboard`: the state a new mob needs, the mod goals a puppet keeps, and when the mod holds a mob still.
3. If a feature depends on chance, set its config in `Modreel/run-film/config` and write it in `Modreel/film/SCRIPT.md`.
4. Film one draft shot of the main feature before you build the set. If the mod's effect does not show up there, nothing else matters yet.

## A story with no mod

The studio lives in a Fabric project, so a story needs one. This skill has an empty one, ready for the studio:

```
cp -r <skill>/studio/blank <new folder>
node <skill>/scripts/setup.mjs --project <new folder> --langs es
```

It is Fabric 1.20.1. For another version, before setup, write in its `gradle.properties` `minecraft_version`, `java_version` (21 for 1.20.5 to 1.21.x, 25 from 26.1) and the `fabric_version` of [Fabric API](https://modrinth.com/mod/fabric-api) for it, such as `0.116.19+1.21.1`, and the version in `fabric.mod.json`. From 26.4 also set `fabric_loader_version=0.20.1`: its Fabric API refuses 0.19. Use it only when the story needs blocks or mobs of that version.

Make it a git repo, because the plans, the storyboard and `series.md` live there. The mod hooks in `Storyboard` stay empty. Other mods with decoration blocks or creatures go in as `modImplementation` dependencies (`implementation` from 26.1) in its `build.gradle`.

## Git

Work on a branch. Commit the engine, the storyboard, `edit.json`, `SCRIPT.md` and the `build.gradle` block. `Modreel/.gitignore` keeps `run-film` and `output` out. Never commit videos, shaders or Minecraft assets. Follow the repo's own rules for commits and reviews.
