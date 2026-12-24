# Setup

Needs: Node 18 or newer, ffmpeg 7 or newer on the path, the JDK of the Minecraft version (17, 21 or 25), a mod on Fabric, NeoForge or Forge, and a graphics card that runs shaders. It opens a real game window while filming.

```
node <skill>/scripts/setup.mjs --project <repo root> --langs en,es
node <skill>/scripts/film.mjs --project <repo root> all --draft
```

`setup` finds the loader and the version, and installs the engine for them. If it says that there is no port, make it: [versions.md](versions.md).

`setup` is safe to run again: it refreshes the engine and never touches the storyboard or the edit. It adds one folder, `Modreel`, at the root of the project. It holds only the user's things:

- `Modreel/film/`: the plans, `edit.json` and the mod's shots, `Storyboard.java`. Yours. In a multi-loader repo the shots are in `Modreel/film/<module>/`, such as `Modreel/film/fabric/Storyboard.java`. Your own resources, if any, go in `resources` next to the storyboard.
- `Modreel/input/`: your files. Setup creates only its README.
- `Modreel/output/`: only what is finished: videos, GIFs and thumbnails, with the previews apart in `output/preview`. The first render creates it.
- `Modreel/.gitignore`: git ignores the whole folder, so nothing of it shows up as a change.

Everything else is in the work folder, `~/.modreel/<project>-<id>/`, written `<work>` in these files. `setup.mjs` and `film.mjs` print its full path. The environment variable `MODREEL_HOME` changes where `~/.modreel` is. If the project is on another Windows drive than it, the folder is `<root>/.gradle/modreel`.

- `<work>/src`: the engine, such as `<work>/src/java/modreel/studio`. Do not edit it there, edit it in this skill and run setup again.
- `<work>/film.gradle` and `<work>/port.json`: the `film` source set, the `runFilm` task and the port in use. No published jar contains any of it: check that once with `unzip -l`.
- `<work>/run`: the film world, the config, the mods, the shaders, the takes and the logs.

It is safe to delete the work folder to free space: setup makes it again. The takes then have to be filmed again, and changes to the mod's config in `<work>/run/config` are lost (they are in `SCRIPT.md`). Moving or renaming the project starts a new work folder.

The only thing outside `Modreel` in the project is a short block at the end of the module's `build.gradle`. It does nothing unless modreel's scripts run Gradle, so IDEs, CI and teammates without the work folder are not affected. For the same reason `gradlew runFilm` does not work by hand: use `film.mjs`. The project's `.gitignore` is not touched.

On a project of an older layout (`tools/film`, or `Modreel/src` and `Modreel/run-film` in the repo), run setup again: it moves everything, and nothing of yours is lost. Leftovers go to `<work>/old-src`. If a folder is in both places, it leaves the old one and says so.

Both layouts work: a mod with `src/main` at the root, and a multi-loader repo with `fabric/`, `neoforge/` or `forge/` modules. It takes them in that order; `--module` picks one. A repo holds the studio for one module at a time: to change, run setup with the other. The build plugin must be Fabric Loom, ModDevGradle (also its legacyforge plugin) or ForgeGradle 6. `build.gradle.kts` is not supported. NeoForge 26.4.1 needs ModDevGradle 2.0.150 or newer (2.0.146 cannot build Minecraft).

`film.mjs` leaves each take in `<work>/run/film/<shot>.mp4` (vertical ones in `<work>/run/film-vertical`), its contact sheet in `<shot>.sheet.png`, and the full log in `<work>/run/film.log`. Read the log when a take is missing. `<shot>.take.json` records which source the take was made from: `all` compares it to skip the takes that are still good.

The first run downloads the shader mods of that version (Sodium and Iris, or Embeddium and Oculus) and Complementary Reimagined from Modrinth into `<work>/run`. They are not redistributed.

**The user's files go in `Modreel/input/`**: `skins`, `voices`, `music`, `sounds` and `fonts`. Make the subfolder when there is something to put in it. The edit names them from there, as in `voices/ana-01.wav`. Look in that folder before you write a plan, and use what is there. Tell the user to leave their files there, never in `Modreel/film`.

Three places, never mixed: `Modreel/input/` and `Modreel/film/` are the user's, `Modreel/output/` is finished, `<work>` is work.

## Wire the mod in

1. The default `origin()` is a flat meadow that works with the default seed. To film somewhere else, scan with `node <skill>/scripts/film.mjs --project <root> --scan`, pick a spot and put it there.
2. Fill the three hooks in `Storyboard`: the state a new mob needs, the mod goals a puppet keeps, and when the mod holds a mob still.
3. If a feature depends on chance, set its config in `<work>/run/config` and write it in `Modreel/film/SCRIPT.md`.
4. Film one draft shot of the main feature before you build the set. If the mod's effect does not show up there, nothing else matters yet.

## A story with no mod

The studio lives in a Fabric project, so a story needs one. This skill has an empty one, ready for the studio:

```
cp -r <skill>/studio/blank <new folder>
node <skill>/scripts/setup.mjs --project <new folder> --langs es
```

It is Fabric 1.20.1. For another version, before setup, write in its `gradle.properties` `minecraft_version`, `java_version` (21 for 1.20.5 to 1.21.x, 25 from 26.1) and the `fabric_version` of [Fabric API](https://modrinth.com/mod/fabric-api) for it, such as `0.116.19+1.21.1`, and the version in `fabric.mod.json`. From 26.4 also set `fabric_loader_version=0.20.1`: its Fabric API refuses 0.19. Use it only when the story needs blocks or mobs of that version.

Make it a git repo and add `Modreel/film` to it (see Git below), because the plans, the storyboard and `series.md` live there. The mod hooks in `Storyboard` stay empty. Other mods with decoration blocks or creatures go in as `modImplementation` dependencies (`implementation` from 26.1) in its `build.gradle`.

## Git

Work on a branch. Commit only the `build.gradle` block: git ignores `Modreel`, so the plans, the storyboard and the edits exist only on this computer. If the user wants them in git (a story, a series, a team), run `git add -f Modreel/film` and setup again: from then on git ignores only `Modreel/output`. If the repo is public, warn them before you add `Modreel/input`. Never commit videos, shaders or Minecraft assets. Follow the repo's own rules for commits and reviews.
