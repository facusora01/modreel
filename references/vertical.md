# Vertical: reels, TikTok, Shorts

A reel is not a trailer that got cropped. It is filmed at 1080x1920, with its own shots.

```
node <skill>/scripts/film.mjs --project <root> shot1,shot2 --vertical --draft
node <skill>/scripts/post.mjs --project <root> --edit Modreel/film/<name>.json --preview
```

Vertical takes land in `Modreel/run-film/film-vertical`, so they never replace the trailer's. The edit file needs `"format": "vertical"`, which also makes `post.mjs` read from that folder. For a GIF of a vertical take, add `--vertical`.

## Shape

- **The first second is the hook.** Start with the strangest picture of the video, already moving. No title, no logo, no flight over the set.
- One idea: hook, build, payoff. A second lesson is a second reel.
- 10 to 30 s. Shots of 1.5 to 4 s. A calm or sad reel may go slower, but its first second still needs a strong picture.
- Make it loop: the last frame leads back into the first.
- The mod's name goes at the end, over the last picture, for 1.5 s. No separate end card.

## Frame

- The fov in a camera key is the **vertical** one. At the same fov, a vertical picture shows about a third of the width of a horizontal one. For the same width, raise the fov (60 to 75) or step back.
- Stack things in depth and height, not side by side: culprit in front and low, victim behind and high.
- One subject in the middle third. Two mobs side by side do not fit.
- Move the camera forward, back, up or down. A sideways pan loses the subject at once. Use `follow` for anything that walks across.
- Fill the height: a door, a tree, a roof, stairs, a fall.

A shot used in both formats needs two cameras. The scene stays the same:

```java
if (Film.VERTICAL) s.cam().at(0, 4, 1.2, 3, 0, 0.8, 0, 66);
else s.cam().at(0, 6, 1.2, 3, 0, 0.8, 0, 44);
```

## Captions

- The app covers the bottom fifth, the top tenth and the right edge. Keep text and faces between 12% and 78% of the height. `lower` already sits at `y` 0.78 in this format.
- At most five words. Bigger beats longer. The hook has a caption from the first frame.
- Many people watch without sound: it must work on mute.

## Sound

The game's sounds come first. Music starts on the first frame, with no fade in, unless silence is the hook.
