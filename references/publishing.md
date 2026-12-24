# Thumbnails and publishing

## Thumbnail

One frame, one face, one question.

- Use the strongest face of the video in its feeling: the culprit's stare for a comedy, the hero from below for an epic, one lit face in the dark for horror. Not the logo, and a landscape only if the place is the story.
- Text: 2 to 5 words that make the viewer ask something. `WHO LET HIM IN?` beats the name of the mod. Never repeat the video's title.
- The face on one side, the text on the other. The text never covers the face. Keep the bottom right corner empty: YouTube puts the length there.
- Mod name small, below the text.
- One per language. Check it at 200 pixels wide, the size people see.

```
node <skill>/scripts/thumb.mjs --project <root> --shot stare --t 19.5 \
  --text "*WHO LET*\nHIM IN?" --sub "MyMod - Minecraft mod" --side right --out <root>/Modreel/output/thumb-en.jpg
```

The text takes the largest size that fits its half; `--scale` forces another. Look at the result: if the text covers a subject, change `--crop`, `--side` or the second of the take.

Make two or three options and show them in one image. YouTube asks for a verified account to use custom thumbnails.

## Video texts

Write one file per language: title, description, tags.

- **Title**, under 100 characters, the important part in the first 60: `MyMod: the promise | Minecraft mod (Forge, NeoForge, Fabric)`. Only name loaders that have a published file.
- **Description**: the promise in two sentences, in the tone of the video. Then *How to play* in 4 or 5 lines, so that the video is the tutorial. Then download links, versions and where to install it, source code, shader and music credits.
- **Tags**: one `minecraft mod <version>` for every Minecraft version with a published file, because people search by version. Then the mod's name, two or three topic phrases and the loaders. Read the versions from the mod page, not from memory. The limit is 500 characters, and a tag with spaces counts two more.
- Say what was changed for the film, in one line.
- Check every link. A project under review on Modrinth gives a 404 to everyone else.

## Reel texts

One file per language: a caption of one or two lines that starts with the hook, then the name of the mod or series and where to find it, then 3 to 5 hashtags (`#minecraft`, `#minecraftmods`, the topic). For Shorts, add a title under 60 characters. Links in captions do not open on TikTok or Instagram, so write "link in bio" only if the user has one there.

## Episode texts

Title: `Series name | E01: episode title`. Description: one or two sentences of plot with no spoilers, the link to the previous and the next episode, then shader and music credits. No *How to play*, unless the series is about a mod.

## Mod pages

The video goes **above the first paragraph**, because people do not read the page.

- **Modrinth** shows YouTube embeds in the description:
  `<iframe width="560" height="315" src="https://www.youtube-nocookie.com/embed/VIDEO_ID" title="MyMod" frameborder="0" allowfullscreen></iframe>`
  With a token it can be changed by API: `PATCH https://api.modrinth.com/v2/project/<id>` with `{"body": "..."}`. Save the current body first, change only what you must, then read it back and compare.
- **CurseForge** has no API for descriptions. Give the user the block to paste and the place to paste it.
- **GitHub README**: the thumbnail as a link to the video.

Use the English video on pages in English, with a link to the others below.

## Permission

Uploading a video and changing a public page are public actions. Do them only when the user has asked for that video on that site, and never guess an account. If you have no access, prepare every file and say exactly what is left to do.
