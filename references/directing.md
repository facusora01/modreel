# Directing: set, camera, actors

The engine runs the game at a fixed step: each picture is 1/60 s of film however long it takes to draw, and the server does exactly one tick every 3 pictures. The camera never stutters, even with heavy shaders.

## Storyboard

The mod's `Storyboard` implements `Reel`:

```java
public final class Storyboard implements Reel {
    public BlockPos origin() { return new BlockPos(-776, 82, 248); }  // first air block in the middle of the set
    public List<Shot> shots() { return List.of(open(), floor()); }
    public void spawned(Mob mob) { }          // give a new mob its starting state
    public boolean keepGoal(Goal g) { ... }   // goals a Puppet keeps, such as the mod's own pose goal
    public boolean resting(Mob m) { ... }     // true while the mod holds it still
}
```

Coordinates are relative to the origin. `y` 0 is the first air block, so the ground is `y` -1.

```java
new Shot("floor", 10, GOLDEN, s -> {            // name, seconds, time of day
    Set.build(s);
    Puppet pig = s.puppet(s.mob(EntityType.PIG, 2.6, 0, -0.6, 270));
    Actor steve = s.actor("Steve", false, 0.5, 0, -5.5, -90);   // false = wide arms
    s.at(0.1, () -> pig.path(List.of(p(6.5, 0), p(8.4, -0.8)), 1.5).lookAt(9.5, 1.7, -7));
    s.cam().at(0, 14.7, 0.7, 2.9,  7.6, 0.5, -0.6,  44)         // second, camera xyz, look-at xyz, fov
           .at(8, 14.9, 2.2, 3.1, 10.2, 0, -0.2, 58);
});
```

| Piece | Does |
|---|---|
| `Stage` | `set`, `fill`, `flatten`, `mob`, `puppet`, `actor`, `at(second, run)`, `cam()` |
| `Actor` | a player: `walkTo`, `path`, `lookAt`, `hold`, `swing`, `crouch`, `jump`, `hit`, `interact`, `use` |
| `Puppet` | a mob with its own ideas removed: `walkTo`, `path`, `lookAt`, `face`; the mob is `.mob` |
| `Cam` | `at(...)` keys, `follow(entity, yOffset, smooth, from, to)`, `handheld(amount)` |

**Puppet or free?** Use a puppet for anyone the story depends on. Leave mobs free when their own behaviour is the subject (a herd that grazes) or when they are background. Free mobs walk out of frame.

## The set

- **One set for the whole video.** Place everything so that shots connect: the mud is in front of the house door, the garden has its back to both.
- Pick the spot with the scan (`-Pscan`): flat land, a nice skyline, no village. `flatten` blends the edges into the terrain.
- Light floors show dark marks, and dark floors hide them. Choose blocks for what they must reveal.
- Keep walking lanes one block wider than the mob. Keep full blocks away from tight turns: mobs step up on them.
- Leave the ground bare where a camera is low. Grass and fences right in front of the lens ruin more shots than anything else.
- Dress it: lanterns on posts, a crop patch, a hay bale, a window with a view. Thirty blocks of detail make it look like a place.

## Camera

- Choose the height for the feeling: below the eyes makes a subject powerful, level makes it equal, above makes it small or lost.
- One slow move per shot, or none. A still camera makes the viewer wait. Push in for a feeling, pull out to reveal, orbit to show a thing. Two or three keys are enough.
- Keep the camera at the height of the subject: 0.5 to 1.5 for animals. Looking down makes them toys, so do it only on purpose.
- Fov 38 to 46 for faces, 50 to 58 for rooms and landscapes.
- Put the subject on a third, with room in the direction it looks. Leave the bottom fifth free for captions.
- Use `follow` for anything fast. Smooth time 0.2 s for a charge, 0.5 s for a walk. Keyed pans miss moving mobs.
- Match the geography between cuts: if the pig goes in from the left, the next shot shows it coming from that door.
- Show marks and trails from above eye level (camera at 1.8 to 2.2). From the floor they turn into thin lines.

## Light

The hour is the strongest tool for the feeling. Early morning (1200): calm, a beginning. Noon (4000): action, clarity. Afternoon (9800 to 11300): warmth, memory. Sunset (12000): an ending, something epic. Night (15000 to 18000): fear, loneliness; it needs a lantern or a fire near the subject, or the picture is black. Film one draft of each night shot first. The engine always sets a clear sky. Keep the sun behind or beside the camera. Interiors need a window behind the subject and one or two lanterns.

## Movement that looks alive

- Give each path **stops with a reason**: the window, the bookshelf. Look at it for half a second to a second.
- Keep the points of a path at least 1.5 blocks apart. A mob cannot reach points closer than its turning circle and will circle them.
- Start an action 0.5 s after the cut, and leave 0.5 s after it ends. The editor needs both.
- Actors: look first, then turn, then act. Stop the hands when something is noticed.
- Scenes that continue (enter, wander, sit, get caught) must run **the same script from the start** in each take, so trails and positions match. Film later seconds of the same events from another camera.

## Time-lapse

Film the process long (40 to 60 s) and set `"speed": 6` in the edit. Crowd the scene so that something changes every second.
