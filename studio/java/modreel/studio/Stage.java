package modreel.studio;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;
import java.util.function.Supplier;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.core.BlockPos;
import net.minecraft.network.protocol.game.ClientboundGameEventPacket;
import net.minecraft.network.protocol.game.ClientboundSetCarriedItemPacket;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.MenuProvider;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.tags.BlockTags;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.LightningBolt;
import net.minecraft.world.entity.MobSpawnType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.entity.EntityTypeTest;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.phys.Vec3;

/**
 * What a shot's setup builds with: blocks, actors, mobs, puppets and a timeline. Everything runs on the server
 * thread and uses coordinates relative to Film.ORIGIN (y 0 is the first air block above the ground, so the
 * ground is y -1). Everything made here is removed when the shot ends.
 */
public final class Stage {
    private record Event(int tick, long order, Runnable run) {
    }

    public static Stage current;

    public final ServerLevel level;
    public final Shot shot;
    private final Map<BlockPos, BlockState> undo = new HashMap<>();
    private final List<Actor> actors = new ArrayList<>();
    private final List<Puppet> puppets = new ArrayList<>();
    private final List<ChunkPos> forced = new ArrayList<>();
    private final PriorityQueue<Event> events = new PriorityQueue<>((a, b) ->
            a.tick != b.tick ? Integer.compare(a.tick, b.tick) : Long.compare(a.order, b.order));
    final java.util.Set<java.util.UUID> mine = new java.util.HashSet<>();
    private long order;
    private int takeTick;
    private volatile boolean taking;
    private Actor hudActor;
    /** Ticks left to run unfilmed, or 0. */
    private volatile int rehearsal;
    private int filmedTicks;
    /** The first thing that went wrong: the shot has failed. */
    volatile String failure;

    Stage(ServerLevel level, Shot shot) {
        this.level = level;
        this.shot = shot;
        current = this;
        // keep the set's chunks loaded
        for (int cx = -2; cx <= 2; cx++) {
            for (int cz = -2; cz <= 2; cz++) {
                ChunkPos c = new ChunkPos((Film.ORIGIN.getX() >> 4) + cx, (Film.ORIGIN.getZ() >> 4) + cz);
                level.setChunkForced(c.x, c.z, true);
                forced.add(c);
            }
        }
    }

    /**
     * Whether the set's chunks take entities yet. An animal added earlier only joins the world later, and joining is
     * when the mod sets it up: that would undo what the shot had already given it.
     */
    boolean loaded() {
        return forced.stream().allMatch(c -> level.areEntitiesLoaded(c.toLong())
                && level.isPositionEntityTicking(c.getMiddleBlockPosition(Film.ORIGIN.getY())));
    }

    public Cam cam() {
        return shot.cam;
    }

    // ------------------------------------------------------------------ blocks

    public void set(int x, int y, int z, BlockState state) {
        put(x, y, z, state, 3);
    }

    private void put(int x, int y, int z, BlockState state, int flags) {
        BlockPos pos = Film.ORIGIN.offset(x, y, z);
        level.setBlock(pos, state, flags);
    }

    /** Before any block of the level changes: remember it, for the end of the shot. */
    public void changed(ServerLevel in, BlockPos pos) {
        if (in == level && !undo.containsKey(pos)) undo.put(pos.immutable(), level.getBlockState(pos));
    }

    public void fill(int x1, int y1, int z1, int x2, int y2, int z2, BlockState state) {
        for (int x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
            for (int y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
                for (int z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) {
                    set(x, y, z, state);
                }
            }
        }
    }

    /**
     * Level the ground to y -1 (grass over dirt) in this rectangle and clear everything above it. Around it the
     * ground eases back into the natural terrain over 10 blocks, so the set sits on a gentle slope, not a cliff.
     */
    public void flatten(int x1, int z1, int x2, int z2) {
        int margin = 10;
        for (int x = x1 - margin; x <= x2 + margin; x++) {
            for (int z = z1 - margin; z <= z2 + margin; z++) {
                double d = Math.max(Math.max(x1 - x, x - x2), Math.max(z1 - z, z - z2));
                BlockPos col = Film.ORIGIN.offset(x, 0, z);
                int nat = naturalTop(col.getX(), col.getZ()) - Film.ORIGIN.getY();
                double t = d <= 0 ? 0 : Mth.smoothstep(Math.min(1, d / margin));
                int top = (int) Math.round(Mth.lerp(t, 0, nat));
                for (int y = Math.max(nat, top) + 14; y >= top; y--) put(x, y, z, Blocks.AIR.defaultBlockState(), 18);
                put(x, top - 1, z, Blocks.GRASS_BLOCK.defaultBlockState(), 18);
                for (int y = top - 2; y >= Math.min(top, nat) - 4; y--) put(x, y, z, Blocks.DIRT.defaultBlockState(), 18);
            }
        }
    }

    /** First air block above the ground at a column, looking past trees and plants. */
    private int naturalTop(int x, int z) {
        int y = level.getHeight(Heightmap.Types.MOTION_BLOCKING_NO_LEAVES, x, z);
        BlockPos.MutableBlockPos p = new BlockPos.MutableBlockPos(x, y, z);
        while (y > level.getMinBuildHeight()) {
            p.setY(y - 1);
            BlockState b = level.getBlockState(p);
            if (!(b.isAir() || b.is(BlockTags.LOGS) || b.is(BlockTags.LEAVES) || b.canBeReplaced())) break;
            y--;
        }
        return y;
    }

    // ------------------------------------------------------------------ world

    /** Time of day and weather come from the shot; rain is at full strength from the first frame, or gone. */
    void weather() {
        level.setDayTime(shot.dayTime);
        boolean wet = shot.rain || shot.thunder;
        boolean was = level.getRainLevel(1) > 0;
        level.setWeatherParameters(wet ? 0 : 1_000_000, wet ? 1_000_000 : 0, wet, shot.thunder);
        if (!wet && !was) return;
        level.setRainLevel(wet ? 1 : 0);
        level.setThunderLevel(shot.thunder ? 1 : 0);
        // the server only tells the client about levels that change on their own
        ServerPlayer d = director();
        d.connection.send(new ClientboundGameEventPacket(
                wet ? ClientboundGameEventPacket.START_RAINING : ClientboundGameEventPacket.STOP_RAINING, 0));
        d.connection.send(new ClientboundGameEventPacket(ClientboundGameEventPacket.RAIN_LEVEL_CHANGE, wet ? 1 : 0));
        d.connection.send(new ClientboundGameEventPacket(ClientboundGameEventPacket.THUNDER_LEVEL_CHANGE, shot.thunder ? 1 : 0));
    }

    /** A lightning bolt to look at: no fire, no damage. */
    public void lightning(double x, double y, double z) {
        LightningBolt bolt = EntityType.LIGHTNING_BOLT.create(level);
        bolt.moveTo(Film.abs(x, y, z));
        bolt.setVisualOnly(true);
        mine.add(bolt.getUUID());
        level.addFreshEntity(bolt);
    }

    // ------------------------------------------------------------------ HUD and menus

    /** The real player behind the camera: its HUD and menus are the ones filmed. Reset when the shot ends. */
    public ServerPlayer director() {
        return Film.localPlayer(level.getServer());
    }

    /** From now on the HUD is the actor's: inventory, held slot, armor, health, food, xp and effects. */
    public void hudOf(Actor actor) {
        hudActor = actor;
        mirror();
    }

    private void mirror() {
        ServerPlayer d = director();
        Inventory from = hudActor.getInventory();
        Inventory to = d.getInventory();
        for (int i = 0; i < from.getContainerSize(); i++) {
            if (!ItemStack.matches(from.getItem(i), to.getItem(i))) to.setItem(i, from.getItem(i).copy());
        }
        if (to.selected != from.selected) select(d, from.selected);
        // never 0: that would put the death screen on the film
        d.setHealth(Math.max(0.5f, hudActor.getHealth()));
        d.setAbsorptionAmount(hudActor.getAbsorptionAmount());
        d.getFoodData().setFoodLevel(hudActor.getFoodData().getFoodLevel());
        d.getFoodData().setSaturation(hudActor.getFoodData().getSaturationLevel());
        if (d.experienceLevel != hudActor.experienceLevel || d.experienceProgress != hudActor.experienceProgress) {
            d.experienceProgress = hudActor.experienceProgress;
            d.setExperienceLevels(hudActor.experienceLevel);
        }
        for (MobEffectInstance e : List.copyOf(d.getActiveEffects())) {
            if (!hudActor.hasEffect(e.getEffect())) d.removeEffect(e.getEffect());
        }
        for (MobEffectInstance e : hudActor.getActiveEffects()) {
            MobEffectInstance has = d.getEffect(e.getEffect());
            // not visible: the icon shows, but no particles swirl around the camera
            if (has == null || has.getAmplifier() != e.getAmplifier()) {
                d.addEffect(new MobEffectInstance(e.getEffect(), e.getDuration(), e.getAmplifier(), e.isAmbient(), false, e.showIcon()));
            }
        }
    }

    private static void select(ServerPlayer d, int slot) {
        d.getInventory().selected = slot;
        d.connection.send(new ClientboundSetCarriedItemPacket(slot));
    }

    /** Open a server menu (a chest, a mod's machine) for the director; its screen is filmed. */
    public void menu(MenuProvider provider) {
        director().openMenu(provider);
    }

    /** Open a screen that needs no server menu. The supplier runs on the client thread. */
    public void screen(Supplier<Screen> screen) {
        director().doCloseContainer();
        Minecraft mc = Minecraft.getInstance();
        mc.execute(() -> {
            mc.player.containerMenu = mc.player.inventoryMenu;
            mc.setScreen(screen.get());
        });
    }

    public void closeMenu() {
        ServerPlayer d = director();
        if (d.containerMenu != d.inventoryMenu) {
            d.closeContainer();
            return;
        }
        Minecraft mc = Minecraft.getInstance();
        mc.execute(() -> {
            if (mc.screen != null) mc.setScreen(null);
        });
    }

    /** Where the cursor is in an open screen, in gui-scaled pixels: for hovering and tooltips. It is not drawn. */
    public void mouse(double x, double y) {
        Director.mouseX = x;
        Director.mouseY = y;
    }

    private void resetDirector() {
        closeMenu();
        mouse(0, 0);
        ServerPlayer d = director();
        d.getInventory().clearContent();
        select(d, 0);
        d.removeAllEffects();
        d.setHealth(d.getMaxHealth());
        d.setAbsorptionAmount(0);
        d.getFoodData().setFoodLevel(20);
        d.getFoodData().setSaturation(5);
        d.experienceProgress = 0;
        d.totalExperience = 0;
        d.setExperienceLevels(0);
        d.clearFire();
    }

    // ------------------------------------------------------------------ entities

    /** A player actor. slim picks the Alex model, otherwise Steve. */
    public Actor actor(String name, boolean slim, double x, double y, double z, float yaw) {
        Actor a = Actor.spawn(level, name, slim, Film.abs(x, y, z), yaw);
        actors.add(a);
        mine.add(a.getUUID());
        return a;
    }

    /** Any mob with its own AI (free); {@link Reel#spawned} runs once it has joined. Wrap it with {@link #puppet(Mob)} to script it. */
    public <T extends Mob> T mob(EntityType<T> type, double x, double y, double z, float yaw) {
        T m = type.create(level);
        Vec3 p = Film.abs(x, y, z);
        m.moveTo(p.x, p.y, p.z, yaw, 0);
        m.setYHeadRot(yaw);
        m.setYBodyRot(yaw);
        m.finalizeSpawn(level, level.getCurrentDifficultyAt(m.blockPosition()), MobSpawnType.COMMAND, null, null);
        m.setPersistenceRequired();
        level.addFreshEntity(m);
        mine.add(m.getUUID());
        Film.reel.spawned(m);
        return m;
    }

    /** Takes the mob's AI away; it only does what the Puppet says. */
    public Puppet puppet(Mob mob) {
        Puppet p = new Puppet(mob);
        puppets.add(p);
        return p;
    }

    /** Run this at second t of the take, on the server thread, at that exact tick. */
    public void at(double seconds, Runnable run) {
        events.add(new Event((int) Math.round(seconds * 20) + 1, order++, run));
    }

    // ------------------------------------------------------------------ lifecycle

    void startTake() {
        taking = true;
    }

    /** Run the warmup and the whole take now, as fast as the server can, without rolling. */
    void rehearse() {
        filmedTicks = (int) Math.round(shot.seconds * 20);
        rehearsal = shot.warmup + filmedTicks + 1;
    }

    public static boolean rehearsing() {
        Stage s = current;
        return s != null && s.rehearsal > 0;
    }

    void fail(String what) {
        if (failure == null) failure = what;
    }

    /** At the start of every locked server tick. */
    static void serverTick(MinecraftServer server) {
        Stage s = current;
        if (s == null) return;
        if (s.rehearsal > 0) {
            if (s.failure != null || s.rehearsal == 1) {
                if (s.failure == null) {
                    for (Actor a : s.actors) a.way.leftover(a);
                    for (Puppet p : s.puppets) p.way.leftover(p.mob);
                }
                s.rehearsal = 0;
                return;
            }
            if (--s.rehearsal <= s.filmedTicks) s.taking = true;
        }
        try {
            if (s.taking) {
                s.takeTick++;
                while (!s.events.isEmpty() && s.events.peek().tick <= s.takeTick) s.events.poll().run.run();
            }
            // not during the take: chicks that hatch and things that get dropped belong in it
            if (!s.taking && server.getTickCount() % 10 == 0) s.sweep();
            if (s.hudActor != null) s.mirror();
            for (Puppet p : s.puppets) p.tick();
        } catch (RuntimeException e) {
            Film.LOG.error("shot script failed", e);
            s.fail("shot script failed: " + e);
        }
    }

    /** The blocks the shot changed, as they are now. */
    Map<BlockPos, BlockState> changes() {
        Map<BlockPos, BlockState> now = new HashMap<>();
        for (BlockPos pos : undo.keySet()) now.put(pos, level.getBlockState(pos));
        return now;
    }

    /** Wild animals that came with the chunks are not part of the set. */
    void sweep() {
        for (Entity e : level.getEntities(EntityTypeTest.forClass(Entity.class), x -> !(x instanceof Player) && !mine.contains(x.getUUID()))) e.discard();
    }

    /** Remove everything the shot made and put the blocks back. */
    void cleanup() {
        taking = false;
        current = null;
        resetDirector();
        for (Actor a : actors) a.remove();
        for (Entity e : level.getEntities(EntityTypeTest.forClass(Entity.class), x -> !(x instanceof Player))) e.discard();
        undo.forEach((pos, state) -> level.setBlock(pos, state, 2 | 16));
        forced.forEach(c -> level.setChunkForced(c.x, c.z, false));
        Film.reel.cleared(level);
    }

    /** Top solid surface at a relative column, as a relative y (first air above the ground). */
    public int groundY(int x, int z) {
        BlockPos p = Film.ORIGIN.offset(x, 0, z);
        return level.getHeight(Heightmap.Types.MOTION_BLOCKING_NO_LEAVES, p.getX(), p.getZ()) - Film.ORIGIN.getY();
    }

}
