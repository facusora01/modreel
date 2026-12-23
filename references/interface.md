# Interface: names, HUD and menus

Hidden by default, because a clean picture looks like cinema. Show them only in a shot where they are the subject: a mod that adds a bar, a name with a level, a machine with a screen.

```java
new Shot("forge", 6, NOON, s -> {
    Actor ana = s.actor("Ana", true, 0, 0, 0, 180).hold(new ItemStack(Items.IRON_SWORD));
    s.hudOf(ana);                                             // the HUD is hers
    s.at(1.0, () -> s.menu(new SimpleMenuProvider(...)));     // a chest or a machine of the mod
    s.at(1.5, () -> s.mouse(180, 92));                        // hover: tooltip or highlight
    s.at(4.0, () -> s.closeMenu());
    s.cam().at(0, 2, 1.6, -4, 0, 1.2, 0, 48);
}).hud()
```

| Piece | Does |
|---|---|
| `Shot.names()` | names of actors, and of mobs with a visible custom name |
| `Shot.hud()` | hearts, food, armor, hotbar, effects, and the HUD that mods draw |
| `Stage.hudOf(actor)` | the HUD follows this actor |
| `Stage.director()` | the real player behind the camera, whose HUD is seen. Give it items, health or effects by hand if no actor is involved |
| `Stage.menu(provider)` | opens a server menu, for any block or mod that has one |
| `Stage.screen(() -> new ...)` | opens a screen that exists only on the client, such as a mod's settings or a book |
| `Stage.mouse(x, y)`, `closeMenu()` | cursor for hovering, and close. The cursor itself is not drawn |

- The mouse uses the pixels of the interface: 480x270 in a horizontal video, 360x640 in a vertical one. The same menu needs other numbers in each format.
- The HUD copies what the game knows about an actor. If a mod keeps its own value (mana, thirst), give that value to `s.director()` with the mod's own code.
- The player preview inside the inventory screen comes out almost black. Avoid that screen, or cover it with a cut.
- A menu darkens the world behind it. Hold it 2 to 4 s, long enough to read, and put the caption where it does not cover the slots.
- On a phone a menu is small: cut to it, and show only one thing in it.
- While a take rolls, the user's mouse and keyboard do nothing in the game window.
