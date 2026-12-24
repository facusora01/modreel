<div align="center">

<img src="docs/media/icon.png" width="200" alt="A film set in Minecraft: a director in a chair and a camera operator film two knights, one leaping with a sword and one behind a shield">

<h1><img src="docs/media/wordmark.svg" width="380" alt="modreel"></h1>

**Film cinematic videos inside the real Minecraft, by talking to Claude Code.**

Mod trailers · vertical reels · feature clips · short films · mini series · thumbnails

<a href="https://github.com/facusora01/modreel/releases/latest"><img src="https://img.shields.io/github/v/release/facusora01/modreel?color=007ec6" alt="Latest release"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4c1" alt="License: MIT"></a>
<a href="https://claude.com/claude-code"><img src="https://img.shields.io/badge/Claude%20Code-plugin-d97757?logo=claude&amp;logoColor=white" alt="Claude Code plugin"></a>
<a href="#install"><img src="https://img.shields.io/badge/node-%E2%89%A5%2018-5fa04e?logo=nodedotjs&amp;logoColor=white" alt="Node 18 or newer"></a>
<br>
<a href="#minecraft-versions"><img src="https://img.shields.io/badge/loaders-Fabric%20%7C%20NeoForge%20%7C%20Forge-8a5a3b" alt="Loaders: Fabric, NeoForge and Forge"></a>

<img src="docs/media/hero.webp" width="860" alt="A keeper in a yellow raincoat walks a lamp-lit path in a storm and finds a small cat">

<a href="https://modreel.facundosorasio.com/last-lamp/"><img src="docs/media/nav-watch.svg" alt="Watch the short film"></a>

<a href="#install"><img src="docs/media/nav-install.svg" alt="Install"></a>
<a href="#commands"><img src="docs/media/nav-commands.svg" alt="Commands"></a>
<a href="#how-it-works"><img src="docs/media/nav-how.svg" alt="How it works"></a>
<a href="#minecraft-versions"><img src="docs/media/nav-versions.svg" alt="Versions"></a>
<a href="#limits"><img src="docs/media/nav-limits.svg" alt="Limits"></a>

</div>

You say what you want and how it should feel. modreel writes the script, builds the set, directs the actors, moves the camera, films it in the game, and cuts the video with captions, sound and music.

```
/modreel:trailer epic, about the dragon
/modreel:reel funny, a creeper that ruins a cake
/modreel:episode a lighthouse keeper sees the last lamp go out
```

> [!NOTE]
> Nothing is drawn or generated as an image. Every scene on this page was filmed in Minecraft with this skill, and the shots are in [examples/last-lamp](examples/last-lamp) and, for the icon, [examples/icon](examples/icon).

## One scene, four feelings

The feeling is the first decision, and it is yours. It changes the hour, the weather, the camera, the pace and the music. If you do not name one, modreel asks.

<div align="center">
<img src="docs/media/feelings.webp" width="860" alt="The same character and place filmed as epic, sad, horror and calm">
</div>

## A short film, start to end

<div align="center">
<a href="https://modreel.facundosorasio.com/last-lamp/"><img src="examples/last-lamp/output/last-lamp.jpg" width="720" alt="Thumbnail of the short film The last lamp"></a>

*The last lamp*. Click to open the video, with sound.
</div>

It has a story, a character with her own skin, a storm with directed lightning, captions in two languages, and music composed for it. There is no mod in it: a story only needs the empty project that comes with the skill.

## What it can film

<table>
<tr>
<td width="34%" align="center"><img src="docs/media/reel.webp" width="260" alt="Vertical clip: a creeper looks over the shoulder of a player who shows a cake"></td>
<td>

### Vertical, for phones

`/modreel:reel` films at 1080x1920 in the game. It is not a crop of a wide shot, so the picture stays sharp and the framing is made for a phone. Captions keep clear of the buttons of TikTok, Reels and Shorts.

</td>
</tr>
<tr>
<td align="center"><img src="docs/media/interface.webp" width="380" alt="A fight with name tags, hearts and hotbar, then a chest with a tooltip"></td>
<td>

### Names, HUD and menus

Hidden by default, for a clean picture. A shot can show them when they are the subject: a mod that adds a bar, a level over a mob, a machine with its own screen. The cursor is scripted, so tooltips show when you need them.

</td>
</tr>
<tr>
<td align="center"><img src="docs/media/acting.webp" width="380" alt="Around a campfire one character sits, one lies down and one sleeps, with a cat"></td>
<td>

### Actors and mobs

Players walk, look, fight, use blocks, sit, lie down, sleep and crawl, with your own skins and armor. Mobs follow the script while their mod keeps working on them. Rain, storms and lightning are on cue.

</td>
</tr>
<tr>
<td align="center"><img src="docs/media/looks.jpg" width="380" alt="One frame without color and with the looks epic, sad, horror, warm, and with cinema bars"></td>
<td>

### Color, only if you hint at it

The game's picture stays untouched unless your words suggest a look: epic, sad, horror or warm, for the whole video or one shot. Cinema bars are one word away.

</td>
</tr>
<tr>
<td align="center"><img src="docs/media/type.jpg" width="380" alt="The same title and caption in six pixel fonts"></td>
<td>

### Your lettering, always 8-bit

Captions and thumbnails use the Minecraft font until you ask for another. Bring any font file, choose the colors, the outline and the box. Every font is cut to hard pixels.

</td>
</tr>
</table>

## Commands

| Command | What you get |
|---|---|
| `/modreel:setup` | The film studio added to a mod's repo, adapted to its Minecraft version and loader |
| `/modreel:plan [video]` | Story, shot list, captions and music to approve, with no filming |
| `/modreel:trailer` | The full video of a mod, 60 to 120 s, that also teaches how to play |
| `/modreel:reel [idea]` | A vertical video, 10 to 30 s |
| `/modreel:feature <name>` | One feature, 8 to 25 s, for a mod page or a post |
| `/modreel:episode [premise]` | A short film, or the next episode of a series |
| `/modreel:film <shots>` | Only the shots you name, or only those that changed |
| `/modreel:edit <change>` | A new cut, captions, voices or music, with no filming |
| `/modreel:type [style]` | Another font, colors or box for the text, always 8-bit |
| `/modreel:thumbnail` | A 1280x720 thumbnail per language |
| `/modreel:publish` | Titles, descriptions, tags and mod page text |

Or use your own words with `/modreel`.

## How it works

1. **Plan.** Claude reads your mod, or your premise, and writes the script. You approve it.
2. **Film drafts.** Minecraft opens and rehearses each scene, so nobody gets stuck behind a wall on film. Then it films it. Claude checks a contact sheet of every take, like the one below, and films again only the shots that went wrong.
3. **Preview.** You watch a quick cut and say what to change.
4. **Final.** Everything is filmed in full quality and rendered, one file per language, in the `Modreel/output` folder of your project.

<div align="center">
<img src="docs/media/sheet.jpg" width="720" alt="Contact sheet: twelve frames of one take">
</div>

> [!TIP]
> It stops for you twice, after the plan and after the preview. Say "do it in one go" and it does not stop.

A shot is a few lines of Java, so any scene can be changed and filmed again, the same way each time:

```java
new Shot("cat", 4, NIGHT, s -> {
    set(s);
    kitten(s, 13.2, 0.9, 90).lookAt(9.5, 0.9, 0.2);
    s.cam().at(0, 10.2, 0.55, 0.3,  13.2, 0.45, 0.9,  34)    // second, camera, look at, field of view
           .at(4, 10.9, 0.50, 0.45, 13.2, 0.45, 0.9,  30);
}).thunder()
```

The game runs in slow steps while it films: each picture is exactly 1/60 s, however long it takes to draw. That is why the camera never stutters, even with heavy shaders.

### Sound

- **Game sounds** are logged with their position while filming, and placed again in the mix.
- **Music** is composed for each video with the game's note blocks, or is a file of yours, or is left out for you to add later.
- **Voices** are your own recordings. Each one is tied to its caption, and the rest of the sound drops while someone speaks.

## Install

```sh
git clone https://github.com/facusora01/modreel ~/.claude/skills/modreel
```

Restart Claude Code and type `/modreel:`. The folder loads as a plugin, which gives the commands their prefix.

### Requirements

- [Claude Code](https://claude.com/claude-code), Node 18 or newer, [ffmpeg](https://ffmpeg.org) 7 or newer on the path, and the JDK of your Minecraft version (17, 21 or 25)
- A graphics card that runs shaders. It opens a real game window while it films
- For a mod: its source code, on Fabric, NeoForge or Forge. For a story: nothing else

### First video

In your mod's repo:

```
/modreel:setup
/modreel:plan trailer
```

### Your files, and the videos

`setup` adds one folder, `Modreel`, to your project:

| Folder | What it is for |
|---|---|
| `input/` | Leave here what you want to use: `skins`, `voices`, `music`, `sounds`, `fonts` |
| `output/` | The finished videos, GIFs and thumbnails. Previews are apart, in `output/preview` |
| `film/` | The plans, the edits and your mod's shots |

The film engine, the film world, the shaders and the takes stay out of your project, in `~/.modreel`.

Outside `Modreel`, it only adds a short block at the end of your `build.gradle`.

### Minecraft versions

**modreel adapts itself to the version of your mod.** Run `/modreel:setup`: it finds your Minecraft version and loader, and picks the film engine for them. If there is none yet, Claude makes it right there, and you write no code.

| | 1.20.1 | 1.21 | 1.21.1 | 1.21.2 to 1.21.8 | 1.21.9 | 1.21.10, 1.21.11 | 26.1.2, 26.2, 26.3 |
|---|---|---|---|---|---|---|---|
| **Fabric** | ✅ Ready | 🔧 Adapts | ✅ Ready | ✅ Ready | 🔧 Adapts | ✅ Ready | ✅ Ready |
| **NeoForge** | Use Forge | ✅ Ready, no shaders | ✅ Ready | ✅ Ready | ✅ Ready, no shaders | ✅ Ready | 🔧 Adapts |
| **Forge** | ✅ Ready | 🔧 Adapts | ✅ Ready, no shaders | 🔧 Adapts | 🔧 Adapts | 🔧 Adapts | 🔧 Adapts |

- ✅ **Ready** to film: we filmed it and checked the picture.
- 🔧 **Adapts**, and any other version from 1.17 on, is adapted the first time you use it: Claude fixes the engine's code, films four test shots, looks at them, and keeps the result for the next time.

> [!IMPORTANT]
> That first time opens the game several times and takes longer, more so the further the version is from the ready ones.

## Limits

- The automatic adaptation has not been tried on every version. If something cannot work on yours, Claude tells you.
- If a take shows a missing block or old ground beside the set, ask for that shot again with `/modreel:film <shot>`. The engine waits for the world to be drawn to prevent it, but cannot detect it.
- Claude cannot hear. It checks sound with numbers, and asks you to listen.
- It does not make voices or images with AI.
- What you make can go inside your mod too: a short film, an animation, music or pictures. Minecraft does not play video files by itself, so your mod needs its own code or a library to show them. modreel makes the video, not a live cutscene in the game.

## What is inside

| Folder | Holds |
|---|---|
| [`SKILL.md`](SKILL.md), `skills/` | The rules, and one file per command |
| `references/` | How to write, direct, light, cut, score and publish |
| `studio/` | The film engine for Minecraft, templates, and an empty project for stories |
| `scripts/` | Setup, filming, editing, music and thumbnails. Node only, no packages |
| [`examples/last-lamp`](examples/last-lamp) | The short film: its storyboard and edit, the skin in `input/`, and in `output/` the finished video and thumbnail |

Sodium, Iris and the Complementary shaders are downloaded from Modrinth on the first run. Minecraft's sounds and fonts are read from your own installation. None of them are in this repo.

## Working on modreel

Each change goes in its own branch, made from an updated `main`, and gets in through a pull request. Once it is merged, delete the branch, on GitHub and on your computer:

```sh
gh pr merge --merge --delete-branch
git fetch --prune
```

To see which old branches are already in `main` and safe to delete:

```sh
git branch --merged origin/main       # on your computer: git branch -d <name>
git branch -r --merged origin/main    # on GitHub: git push origin --delete <name>
```

## License

[MIT](LICENSE). Minecraft belongs to Mojang, and the mods and shaders to their authors. This project is not affiliated with Mojang or Microsoft.
