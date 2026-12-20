package modreel.studio;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;


import net.minecraft.core.BlockPos;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.tags.BlockTags;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.MobSpawnType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.player.Player;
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

    static Stage current;

    public final ServerLevel level;
    public final Shot shot;
    private final Map<BlockPos, BlockState> undo = new HashMap<>();
    private final List<Actor> actors = new ArrayList<>();
    private final List<Puppet> puppets = new ArrayList<>();
    private final List<ChunkPos> forced = new ArrayList<>();
    private final PriorityQueue<Event> events = new PriorityQueue<>((a, b) ->
            a.tick != b.tick ? Integer.compare(a.tick, b.tick) : Long.compare(a.order, b.order));
    private final java.util.Set<java.util.UUID> mine = new java.util.HashSet<>();
    private long order;
    private int takeTick;
    private volatile boolean taking;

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
        undo.putIfAbsent(pos, level.getBlockState(pos));
        level.setBlock(pos, state, flags);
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

    /** Clear sky; the time of day comes from the shot. */
    void weather() {
        level.setDayTime(shot.dayTime);
        level.setWeatherParameters(1_000_000, 0, false, false);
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

    /** At the start of every locked server tick. */
    static void serverTick(MinecraftServer server) {
        Stage s = current;
        if (s == null) return;
        try {
            if (s.taking) {
                s.takeTick++;
                while (!s.events.isEmpty() && s.events.peek().tick <= s.takeTick) s.events.poll().run.run();
            }
            // not during the take: chicks that hatch and things that get dropped belong in it
            if (!s.taking && server.getTickCount() % 10 == 0) s.sweep();
            for (Puppet p : s.puppets) p.tick();
        } catch (RuntimeException e) {
            Film.LOG.error("shot script failed", e);
        }
    }

    /** Wild animals that came with the chunks are not part of the set. */
    void sweep() {
        for (Entity e : level.getEntities(EntityTypeTest.forClass(Entity.class), x -> !(x instanceof Player) && !mine.contains(x.getUUID()))) e.discard();
    }

    /** Remove everything the shot made and put the blocks back. */
    void cleanup() {
        taking = false;
        current = null;
        for (Actor a : actors) a.remove();
        for (Entity e : level.getEntities(EntityTypeTest.forClass(Entity.class), x -> !(x instanceof Player))) e.discard();
        undo.forEach((pos, state) -> level.setBlock(pos, state, 2 | 16));
        forced.forEach(c -> level.setChunkForced(c.x, c.z, false));
    }

    /** Top solid surface at a relative column, as a relative y (first air above the ground). */
    public int groundY(int x, int z) {
        BlockPos p = Film.ORIGIN.offset(x, 0, z);
        return level.getHeight(Heightmap.Types.MOTION_BLOCKING_NO_LEAVES, p.getX(), p.getZ()) - Film.ORIGIN.getY();
    }

}
