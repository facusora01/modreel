# Story, feeling and script

## Start with the feeling

Write one sentence before anything else: *the viewer should feel ___ when ___*. "The viewer should feel dread when the last lantern goes out." Then choose the tools for it. The table is a start, not a law: mix rows if the user's feeling needs it.

| Feeling | Story | Camera | Light | Pace | Sound |
|---|---|---|---|---|---|
| Epic | Someone small faces something large, and stands up | Low, wide, slow rise; pull out to reveal the scale | Sunrise or sunset behind the hero | Long shots that get shorter up to the climax | Music that grows, stops before the reveal, and returns on it |
| Tense, horror | The viewer knows something is near. Show it late, and only in part | Still, or a very slow push. Empty space behind the character. `handheld(0.02)` | Night, one lantern | Hold longer than is comfortable, then one fast cut | Almost no music. Steps, a door, silence. A pulse that speeds up for a chase |
| Sad, nostalgic | A small loss: an empty bed, a gate left open | Far away, or close to an object. Slow pull out | Late afternoon, or dawn after a night | Long shots, fades | A slow, falling melody, low; end on wind |
| Calm, wonder | A place or a creature is discovered | Slow drift, subject small in the landscape | Early morning | 5 to 9 s a shot | Sparse music, with the game's sounds in front |
| Adventure | A goal, an obstacle, a way through | `follow`, movement always in one direction | Noon | 2 to 4 s a shot, cut on movement | A steady pulse from the first step |
| Tender | Two characters need each other | Close, at the height of the smaller one | Golden hour | Slow, with a pause after each look | A small motif, or no music |
| Funny | Read [comedy.md](comedy.md) | | | | |

One feeling leads. A second one works as contrast just before the climax: calm before dread, a smile before the loss.

## A story that holds

1. **Someone wants something**, and the picture shows it without a caption.
2. **Something is in the way.** It gets worse at least once.
3. **A choice or a turn** changes the situation. This is the climax, and it gets the best shot of the video.
4. **The result**, seen on a face or in the place. Then stop. Do not explain it.

Plant early what the end needs: the lantern is in the first shot if it goes out in the last.

Blocks have no expressions, so characters act with **distance, stillness, where they look, and what they hold**. A slow turn of the head is a line of dialogue. An item dropped on the floor is a scream.

## Dialogue

Prefer a look or an action. The voice, if there is one, is a file of the user ([voices.md](voices.md)). When words are needed, use a `lower` caption with the name in accent color: `*Ana:* It was open when I came.` One line at a time, at most ten words, with the speaker in frame. A narrator is a `lower` caption with no name.

## Trailer of a mod

It must work as a tutorial in every tone: someone who never read the mod page understands how to play. The feeling changes how the lessons look, not whether they are there.

1. Opening: the place, the name, one line of promise. Under 6 s.
2. The one rule that makes this mod different.
3. What the player has to do about it.
4. What happens over time, or at scale.
5. How to check or control it.
6. What goes wrong if they ignore it.
7. Variety: species, blocks, variants, one move past all of them.
8. The climax: one scene that uses what the viewer has just learned, in the chosen feeling. A battle, a rescue, a loss, a gag.
9. End card: name, loaders.

## A feature clip

8 to 25 s, one idea: **problem, feature, consequence**. Start inside the action, with no title. Show the feature in the first 3 seconds. End on the result. For a page or a post, make it loop: the last frame close to the first.

## A series

`Modreel/film/series.md` is the memory of the series. Read it before each episode, and update it after. It holds:

- premise, main feeling, language, format, length of an episode
- characters: name, skin file, `slim` or not, what they always hold or wear, how they move, what they want
- places: name, origin, and the Java method that builds each one
- look: hours of the day, camera habits, caption style, the motif of each character or place
- episodes: number, title, one line of plot, how it ends, what is still open

Continuity:

- An actor's skin comes from the name, so the same name and the same `slim` always give the same skin. For a series, prefer one skin file per character in `Modreel/input/skins`. Tell characters apart by armor, item and movement too.
- Build each place in one shared Java method that every episode calls. Changes to a place (a burnt roof) are parameters of that method.
- Put the episode in the shot names: `e01-door`, `e02-door`. Takes with the same name overwrite each other.

An episode has its own small story with an end, and leaves one question open. Open with a picture, not with a summary. If the viewer needs the past, give it in one caption or 5 s of old takes.

## Captions

- **One idea, at most seven words**, one line. Put the key word in accent color with `*asterisks*`.
- Say what to do or what happens, not how good it is. `Bare pen, no milk: move the herd`.
- Teach controls exactly: `Sneak + right-click to check on them`, with `with an empty hand` in small type below.
- When the mod answers with a message, show it word for word, with the real values from that take. Check them in the game log.
- The climax needs almost no captions. If you feel you must explain, fix the shot.
- **Translate the feeling, not the words.** For a mod, use the register of its own language file.
- Never claim something in a caption that the picture does not show.

## The plan file

The first line is `Status: draft` or `Status: approved`. Then:

- the feeling, in the one sentence above
- the story in one or two sentences, with the climax marked
- a table: shot, seconds, what we see, camera and light, caption in every language
- the music: composed, a file of the user, or none ([music.md](music.md)). Where it plays, where it is silent, and for a composed one its tempo and mood in one line
- the voices, if there are any: numbered lines, who speaks, which file
- the look, if the user's words suggest one ([look.md](look.md))
- every value changed for the film
- what was left out, and why

Once the edit file exists, captions and cut times are changed only there.
