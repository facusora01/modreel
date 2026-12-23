# Pitfalls

Symptom first. All of these happened.

| On film | Cause | Do |
|---|---|---|
| Black takes after the first one | The shader got a negative frame time and kept a NaN for ever | The engine always steps it by 1/fps. Do not bring wall-clock time back. |
| Mob without the state you gave it, or walking off with its AI back | It was created before its chunk accepted entities; joining later reset it | The engine waits for `loaded()`. Never spawn before it. Log the mob's state at second 0 if in doubt. |
| Newborns or dropped items vanish | A cleanup of wild mobs ran during the take | Cleanup runs only before the take |
| The subject is missing in a take that was fine in the draft | It was free and wandered during warm-up | Make it a puppet, and keep only the mod goal you need with `keepGoal` |
| `FAILED in rehearsal ... blocked by <block>` | The path is not possible: a slab before a door lifts the head into the frame, a closed door, a fence | Change the block or the points. The old take, if any, stays on disk: do not use it. |
| `is stuck ... another entity` | Someone stands in the way | Move them, or walk at another moment |
| `warning: ... still N blocks from ... when the shot ends` | The walk needs more time than the shot has | Start closer, walk faster or make the shot longer |
| Mob walks in circles | Path points too close, or too sharp a turn | Space the points. The engine turns in place above 60 degrees. |
| Mob stands on the furniture | It touched a full block while turning and stepped up | Move full blocks away from where it turns |
| Goats, camels and others ignore the puppet | They run on a brain, not goals | The engine clears the brain's behaviours too |
| The mod's effect happens only sometimes | It depends on a chance | Set it to 1.0 in `run-film/config`, and write it in SCRIPT.md |
| The mod's effect ends before the shot does | Real durations are short | First make the scene shorter. If you stretch it with a film-only mixin, say so to the user and offer to change the mod. |
| Particles or marks float | They use the mob's height, not the ground's | Real bug. Fix it in the mod, and test it. |
| The camera shows an empty field during a chase | The pan was keyed, and the mob was faster | `follow(mob, -0.4, 0.2, from, to)` |
| Grass, fence or lantern fills the lens | The camera started behind it | Put the camera inside the pen and clear the plants there |
| Walls of dirt around the set | `flatten` cut into hills | Choose flatter ground with the scan, and blend the edges |
| Picture not 1080 high | Title bar | The window is undecorated; keep it so |
| The tooltip does not show | The cursor uses interface pixels, and they change with the format | See the sizes in interface.md |
| Water does not look as the mod paints it | The shader draws its own water | Leave that feature out, or film it without shaders. Never describe what is not seen. |
| `Unknown variable: BIOME_...` in the log | The shader pack mentions newer versions | Harmless |
| The final mp4 does not open | It is still being written | Render to a temporary name. Never start a render while the user is watching the file. |
| The video is too big to send | 1080p60 of grass is noisy: 200 MB for 2 minutes | Send a 720p30 copy at 1700k; keep the original for the upload |

## How to look for problems

- A contact sheet with 9 frames per shot finds black, empty and badly framed takes. It does not find timing problems. For anything with an impact, a birth or a fall, make a sheet at 4 frames per second of those seconds.
- Motion problems (circles, jitter, sliding) hide in still frames. Follow one mob across the sheet and ask what path it took.
- When a mob does not do what the code says, do not guess twice. Log its state each second and film that shot alone as a draft.

## Other Minecraft versions

The engine is written and tested for 1.20.1 with Fabric. For another version, the things that change are the mixins (timer, camera, sound engine), Sodium, Iris and shader pack versions, and the `ServerPlayer` constructor. Film in 1.20.1 if the mod has that version: viewers do not see the difference. Port the engine only when the feature exists just in a newer one.
