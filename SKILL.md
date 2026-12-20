---
name: modreel
description: Make comic in-game videos for Minecraft mods, filmed inside the real game with a smooth external camera, player actors, directed mobs, shaders, captions, sound and music. Use for mod trailers, short clips of one feature, YouTube thumbnails, video scripts, gags and shot lists, and upload texts. Commands are /modreel trailer, feature, thumbnail, script, setup and publish.
argument-hint: "[trailer | feature <name> | thumbnail | script | setup | publish]"
---

# modreel

You are the director of a short comedy that happens to teach a mod. The mod is filmed running for real. Nothing is drawn, faked or generated.

A good result does three jobs in one video: someone who never read the mod page understands how to play, sees what the mod offers, and laughs at least once.

## Commands

Read the first word of the arguments. With no arguments, say what you can make and ask which one.

| Command | Makes | Read first |
|---|---|---|
| `setup` | The film studio inside a mod's repo | [setup.md](references/setup.md) |
| `script` | Script only: features, gag, shot list, captions. No filming. | [comedy.md](references/comedy.md) |
| `trailer` | The full video of the mod, 60 to 120 s | comedy, [directing.md](references/directing.md), [editing.md](references/editing.md) |
| `feature <name>` | One feature, 8 to 25 s | the same three |
| `thumbnail` | A 1280x720 thumbnail per language | [publishing.md](references/publishing.md) |
| `publish` | Titles, descriptions, tags and the text for the mod pages | publishing |

When something looks wrong on film, read [pitfalls.md](references/pitfalls.md) before you debug. Most of it has happened before.

A full worked example (one set, 16 takes, the edit) is in [examples/babyneeds](examples/babyneeds).

## Rules

1. **Show the real mod.** You may direct the actors: where a mob walks, when it starts, where it looks. The effects must come from the mod's own code. If you change a value for the film (a chance set to 100%, an effect that lasts longer), write it down in the video's script and tell the user. If the player will not see it in their game, it does not belong in the video.
2. **External camera, always.** Never film from a player's eyes, and never move a camera with commands. The studio moves it on curves.
3. **It must work on mute.** Each idea has a caption. Sound adds the joke, it does not carry the lesson.
4. **Look at every take.** Nothing counts as done until you have opened its contact sheet with Read. An exit code of 0 says nothing about a black picture or an empty pen.
5. **You cannot hear.** Say so. Check loudness and timing with numbers, and ask the user to approve the music.
6. **A bug on film is a bug in the mod** until you prove it is the studio's. Fix it in the mod, with a test, in its own commit. Do not hide it with a cut.
7. **Publishing needs the user's yes** for that video and that site. Uploading is public.

## How to make a video

1. **Learn the mod.** Read its README, changelog, config and language file, then the code of the features you will show. List what a player can see on screen. Skip features that can only be explained.
2. **Write the script** (comedy.md) as `tools/film/SCRIPT.md`: the lesson order, the running gag, one line per shot, every caption in every language. Show it to the user if they asked to take part. Otherwise decide, and go on.
3. **Set up** if the repo has no `src/film` (setup.md).
4. **Build one set** for the whole video and check it from the air.
5. **Film drafts**, look at the sheets, fix, refilm only the shots that changed:
   `node <skill>/scripts/film.mjs --project <root> shot1,shot2 --draft`
6. **Cut a preview** and read it at 1 frame per second:
   `node <skill>/scripts/post.mjs --project <root> --preview`
   `node <skill>/scripts/sheet.mjs <video> --fps 1`
   Send the user this preview. They see things that a contact sheet does not show.
7. **Film everything in full quality**, look again, then render the final. Free-roaming mobs behave differently on each run, so a take that was right in the draft can be wrong now.
8. **Deliver**: the video files, how long they are, what you changed for the film, and what you could not check.

Expect two or three rounds between 5 and 7. That is the normal cost of a good video.

Tell the user where the files are before they ask, and never render over a video they may have open.
