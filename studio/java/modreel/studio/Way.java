package modreel.studio;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Locale;

import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.FlyingMob;
import net.minecraft.world.entity.animal.FlyingAnimal;
import net.minecraft.world.entity.animal.WaterAnimal;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;
import net.minecraft.world.phys.shapes.CollisionContext;

/**
 * The points an Actor or Puppet still has to pass: routed around what is in the way of a straight line, and watched
 * so that one that stops getting closer fails the shot.
 */
final class Way {
    /** How close counts as there: for the author's points, the last of them, and those a way around adds. */
    record Reach(double mid, double last, double turn) {
    }

    /** y may be NaN: whatever it stands on. */
    private record Point(Vec3 at, boolean added) {
    }

    private final Reach reach;
    private final Deque<Point> points = new ArrayDeque<>();
    private boolean routed;
    private Vec3 goal;
    private double best;
    private int idle;

    Way(Reach reach) {
        this.reach = reach;
    }

    void set(List<Vec3> to) {
        points.clear();
        for (Vec3 p : to) points.add(new Point(p, false));
        routed = false;
    }

    boolean isEmpty() {
        return points.isEmpty();
    }

    /** The point to walk to now, or null. */
    Vec3 head() {
        return points.isEmpty() ? null : points.peek().at;
    }

    /** Drops the head if it has been reached. */
    void arrive(Entity e) {
        Point p = points.peek();
        double near = p.added ? reach.turn : points.size() > 1 ? reach.mid : reach.last;
        if (flat(e.position(), p.at) < near) points.poll();
    }

    private static double flat(Vec3 a, Vec3 b) {
        return Math.hypot(b.x - a.x, b.z - a.z);
    }

    private static boolean offGround(Entity e) {
        return e.isPassenger() || e.isNoGravity() || e.isInWater() || e.isInLava() || e instanceof FlyingMob
                || e instanceof FlyingAnimal || e instanceof WaterAnimal;
    }

    private static Route world(Entity e) {
        CollisionContext context = CollisionContext.of(e);
        return new Route((x, y, z) -> {
            BlockPos pos = new BlockPos(x, y, z);
            List<double[]> out = new ArrayList<>();
            for (AABB b : e.level().getBlockState(pos).getCollisionShape(e.level(), pos, context).toAabbs()) {
                out.add(new double[] {x + b.minX, y + b.minY, z + b.minZ, x + b.maxX, y + b.maxY, z + b.maxZ});
            }
            return out;
        });
    }

    /**
     * Once per new path, on its first tick, when the set is built: keep the straight line where it is free, add the
     * points of a way around where it is not. A point with a higher y lets it get up a whole block (jump).
     */
    void route(Entity e, double height, double step, double jump) {
        if (routed) return;
        routed = true;
        if (points.isEmpty() || offGround(e)) return;
        Route route = world(e);
        List<Point> out = new ArrayList<>();
        double x = e.getX(), y = e.getY(), z = e.getZ();
        for (Point p : points) {
            boolean last = p == points.peekLast();
            double near = last ? reach.last : reach.mid;
            double rise = !Double.isNaN(p.at.y) && p.at.y > y + 0.6 ? Math.max(step, 1.25) : jump;
            Route.Body body = new Route.Body(e.getBbWidth() / 2 - 0.001, height, rise, 3);
            Route.Walk w = route.walk(body, x, y, z, p.at.x, p.at.z, near);
            if (!w.ok()) {
                List<double[]> around = route.find(body, x, y, z, p.at.x, p.at.z, near);
                if (around == null) {
                    fail(e, "cannot get from " + at(x, y, z) + " to " + at(p.at.x, p.at.y, p.at.z) + ": " + why(e, route.stopped)
                            + ", and there is no way around within " + Route.RADIUS + " blocks");
                    return;
                }
                double px = x, py = y, pz = z;
                for (double[] a : around) {
                    out.add(new Point(new Vec3(a[0], a[1], a[2]), true));
                    px = a[0];
                    py = a[1];
                    pz = a[2];
                }
                Film.LOG.info("shot {}: {} goes around ({}) through {} points", Stage.current.shot.name, name(e), why(e, w),
                        around.size());
                w = route.walk(body, px, py, pz, p.at.x, p.at.z, near);
            }
            out.add(p);
            x = w.x();
            y = w.y();
            z = w.z();
        }
        points.clear();
        points.addAll(out);
    }

    /** Call on each tick on which it should be getting closer to the head (not while it turns on the spot). */
    void watch(Entity e, double speed) {
        Vec3 head = head();
        if (head == null || speed <= 0) return;
        double d = flat(e.position(), head);
        if (goal == null || flat(goal, head) > 0.5) {
            goal = head;
            best = d;
            idle = 0;
        } else if (d < best - 0.02 * Math.min(1, speed)) {
            best = d;
            idle = 0;
        } else if (++idle >= 20) {
            double near = 0.25;
            Route.Walk w = world(e).walk(new Route.Body(e.getBbWidth() / 2 - 0.001, e.getBbHeight(), Math.min(e.maxUpStep(), 0.6), 3), e.getX(),
                    e.getY(), e.getZ(), head.x, head.z, near);
            fail(e, "is stuck at " + at(e.getX(), e.getY(), e.getZ()) + " going to " + at(head.x, head.y, head.z)
                    + ", no closer for 1 s: " + (w.ok() ? "no block in the way (another entity, or its own movement)" : why(e, w)));
        }
    }

    /** The mob was told to stay put: that is no sign of being stuck. */
    void rest() {
        idle = 0;
    }

    /** At the end of a shot: a warning for one that had not arrived. */
    void leftover(Entity e) {
        if (points.isEmpty() || e.isRemoved()) return;
        Vec3 end = points.peekLast().at;
        Film.LOG.warn("shot {}: warning: {} is still {} blocks from {} when the shot ends", Stage.current.shot.name, name(e),
                String.format(Locale.ROOT, "%.1f", flat(e.position(), end)), at(end.x, end.y, end.z));
    }

    private void fail(Entity e, String what) {
        points.clear();
        Stage.current.fail(name(e) + " " + what);
    }

    private static String name(Entity e) {
        return e.getName().getString();
    }

    /** As the storyboard writes it: relative to the origin. */
    private static String at(double x, double y, double z) {
        x -= Film.ORIGIN.getX();
        z -= Film.ORIGIN.getZ();
        return Double.isNaN(y) ? String.format(Locale.ROOT, "(%.1f, %.1f)", x, z)
                : String.format(Locale.ROOT, "(%.1f, %.1f, %.1f)", x, y - Film.ORIGIN.getY(), z);
    }

    private static String why(Entity e, Route.Walk w) {
        double[] b = w.stop();
        if (b == null) return "nothing to stand on past " + at(w.x(), w.y(), w.z()) + " (a drop of more than 3)";
        BlockPos pos = BlockPos.containing((b[0] + b[3]) / 2, b[1] + 1e-4, (b[2] + b[5]) / 2);
        BlockPos rel = pos.subtract(Film.ORIGIN);
        return "blocked by " + BuiltInRegistries.BLOCK.getKey(e.level().getBlockState(pos).getBlock()) + " at block (" + rel.getX()
                + ", " + rel.getY() + ", " + rel.getZ() + ")";
    }
}
