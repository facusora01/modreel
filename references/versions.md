# Other Minecraft versions and loaders

Plans, editing, music, captions and thumbnails work for every version. Only the film engine depends on it, because it hooks into Minecraft's own code. An engine adapted to one loader and one version is a **port**.

| Port | Shaders |
|---|---|
| Fabric 1.20.1 | Sodium, Iris |
| Fabric 1.21.1 to 1.21.8, 1.21.10, 1.21.11, 26.1.2, 26.2, 26.3 | Sodium, Iris. On 1.21.5 Sodium is a beta: there is no release |
| NeoForge 1.21.1 to 1.21.8, 1.21.10, 1.21.11 | Sodium, Iris. Betas on 1.21.2 (both) and 1.21.5 (Sodium) |
| NeoForge 1.21, 1.21.9 | None: there is no Sodium and Iris pair for them |
| Forge 1.20.1 | Embeddium, Oculus. Lightning bolts look fainter than on Fabric |
| Forge 1.21.1 | None: those mods do not exist for it, so it films with Minecraft's own light |

They are in `<skill>/studio/ports` (a port can serve more versions, listed in `also` in its `port.json`), and `setup.mjs` picks the right one by itself. If there is none, it says so. Make it then, once: every later project on that version uses it.

## Before you make one

- If the mod also has a version with a port, and the feature exists there, film that one. Viewers do not see the difference, and it is done today. If the repo keeps one branch per version, use the branch of that version in its own `git worktree`.
- Otherwise tell the user that this version is new to the skill, that adapting it comes before filming, and that it opens the game several times. Then do it. Do not ask them to write code.
- Older than 1.17 is not supported.

## Make a port

```
node <skill>/scripts/port.mjs start --project <root>    nearest engine, and the shader mods of this version
node <skill>/scripts/port.mjs check --project <root>    compile, shows only the errors
node <skill>/scripts/port.mjs test  --project <root>    films four check shots
node <skill>/scripts/port.mjs save  --project <root>    keeps it in the skill
```

1. `start`. If it lists `.rej` files, those changes did not fit: make them by hand and delete the files. If it names the port of another loader for the same version, read that patch: it holds what Minecraft itself changed.
2. Fix the engine in the project, in `Modreel/src/java/modreel/studio` (`Modreel/src/<module>/java/modreel/studio` in a multi-loader repo), and repeat `check` until it passes. Do not guess names: read the game's code (`genSources`, or `javap` on the mapped jar in the Gradle caches).
3. `test`. A mixin that aims at a method that is gone fails here and not in `check`: read `Modreel/run-film/check.log`. Then open every contact sheet with Read, go through the list that `test` prints, and compare it with a sheet of a port that works. The self checks do not see everything.
4. `save`. It refuses an engine that has not passed `test` exactly as it is.
5. Run `setup.mjs` again and film one real shot of the mod.

Never take a check out to make it pass. If one cannot be met, tell the user what will not work in that version.

A fix that every version needs goes in `<skill>/studio/java`, not in a port. After it, run `test` again on the ports it touches.

## What usually changes

| Part | Example |
|---|---|
| Frame timer | `Timer` became `DeltaTracker.Timer` in 1.21 |
| HUD and crosshair methods | They take a `DeltaTracker` in 1.21. On Forge 1.20.1 `ForgeGui` replaces `Gui.render` |
| Skins | `getSkinTextureLocation` became `getSkin()` |
| Ping packet, server tick time, `ServerPlayer` and its connection | Another package, nanoseconds, more constructor arguments |
| `ResourceLocation`, `finalizeSpawn`, `createFreshLevel` | Other arguments |
| Hurting, spawning, held slot, toasts | `hurtServer`, `EntitySpawnReason`, `ClientboundSetHeldSlotPacket` and `ToastManager` in 1.21.2 |
| Reading the finished frame | From 1.21.5 on the frame is a `GpuTexture`: `Recorder` reads it through its own framebuffer |
| Mouse over a screen | Since 1.21.5 screens read `MouseHandler.getScaledXPos` and `getScaledYPos`: without a mixin there, no tooltips |
| Packets on the client | Since 1.21.10 they wait in their own queue: `Clock` must run `packetProcessor().processQueuedPackets()`, or the shot fails with "lockstep timeout" |
| Saved entity data, sending packets | `ValueInput` and `ChannelFutureListener` by 1.21.8 |
| Mob types | Since 26.2 the constants are in `EntityTypes`, not in `EntityType`: storyboards too |
| Java | 17 up to 1.20.4, 21 up to 1.21.11, 25 from 26.1. The scripts look for it in `JAVA_HOME` and `~/.gradle/jdks` |

| Symptom | Cause |
|---|---|
| "Incompatible mods found!" on Fabric 26.4 and later | Its Fabric API needs Fabric Loader 0.20 or newer: raise it in the project |
| `createMinecraftArtifacts` fails on NeoForge 26.4.1 with "cannot override contents()" | ModDevGradle is too old: 2.0.146 fails, 2.0.150 works |
| A block is missing, or old ground with holes shows beside the set, with no error | Sodium loses a block change that lands while it draws a chunk for the first time. `Film` waits for the world to be drawn before it builds the set, and nothing can detect a miss. Film the shot again; if it repeats, look at `Drawn` |
| Stops with "no title screen after 3 minutes" | Another screen is open, and the message names it. Often a mod that failed to load |
| An actor lying down is turned a quarter | The loader gives a bed direction when there is no bed: see `BedMixin` |
| Blocks are missing at the start of a take, not every time | The take began before Sodium had drawn the changes: its "all drawn" answer only looks at its job queue. `Drawn` asks for more: if this version renamed what it reads in Sodium, fix it there |
| NeoForge 26.2 stops on `LoadingErrorScreen` with only warnings (Sodium and Iris use a deprecated `logoFile`) | The warnings screen waits for a click: `film.gradle` sets `showLoadWarnings = false`. Not yet proven by a passed test |
| NeoForge 26.1.2 crashes with `Missing sampler Sampler1` when an actor holds an item with shaders on | A GL check that only dev runs make: `film.gradle` sets `-Dneoforge.disableGlValidation=true`. Not yet proven by a passed test |
| "lockstep timeout" | The server tick or the ping marker never arrived: look at `PingMixin` and at how this version hands packets to the main thread |
| NeoForge stops at the start with `ValidationGpuDevice cannot be cast` | Its debug layer for the graphics device, which Iris does not accept. `film.gradle` turns it off in `Modreel/run-film/config/neoforge-client.toml` |
| Every take is black, or there are no shaders | The shader mods did not load: look for them in the log |
