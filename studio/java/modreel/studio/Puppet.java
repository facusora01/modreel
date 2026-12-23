package modreel.studio;

import java.lang.reflect.Field;
import java.util.List;

import net.minecraft.util.Mth;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.ai.goal.GoalSelector;
import net.minecraft.world.phys.Vec3;

/**
 * A mob that does only what the script says. Of its goals only those the Reel keeps stay, so the
 * mod's own ticking still works but nothing walks it off. Coordinates relative to Film.ORIGIN.
 */
public final class Puppet {
    public final Mob mob;
    final Way way = new Way(new Way.Reach(0.7, 0.3, 0.3));
    private double speed = 1.0;
    private float heading;
    private boolean moving;
    private Vec3 look;
    private Entity lookEntity;
    private Float facing;

    Puppet(Mob mob) {
        this.mob = mob;
        heading = mob.getYRot();
        try {
            for (String name : new String[] {"goalSelector", "targetSelector"}) {
                Field f = Mob.class.getDeclaredField(name);
                f.setAccessible(true);
                ((GoalSelector) f.get(mob)).removeAllGoals(g -> !Film.reel.keepGoal(g));
            }
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
        // goats, camels and the like are run by a brain instead of goals
        mob.getBrain().removeAllBehaviors();
        mob.getNavigation().stop();
    }

    /** Walk to (x, z); the height is whatever the mob stands on. */
    public Puppet walkTo(double x, double z, double speed) {
        return path(List.of(new Vec3(x, Double.NaN, z)), speed);
    }

    /** Walk through these points in turn, no stop at each. A point with a higher y makes it jump up to it. */
    public Puppet path(List<Vec3> points, double speed) {
        facing = null;
        way.set(points.stream().map(p -> new Vec3(Film.ORIGIN.getX() + p.x,
                Double.isNaN(p.y) ? Double.NaN : Film.ORIGIN.getY() + p.y, Film.ORIGIN.getZ() + p.z)).toList());
        this.speed = speed;
        heading = mob.getYRot();
        moving = true;
        return this;
    }

    public boolean walking() {
        return !way.isEmpty();
    }

    public Puppet lookAt(double x, double y, double z) {
        look = Film.abs(x, y, z);
        lookEntity = null;
        return this;
    }

    public Puppet lookAt(Entity e) {
        lookEntity = e;
        return this;
    }

    /** Turn the whole body to this yaw on the spot, then keep it. */
    public Puppet face(float yaw) {
        facing = yaw;
        heading = mob.getYRot();
        return this;
    }

    void tick() {
        if (Film.reel.resting(mob)) {
            way.rest();
            return;
        }
        way.route(mob, mob.getBbHeight(), mob.maxUpStep(), mob.maxUpStep());
        if (!way.isEmpty()) {
            way.arrive(mob);
            if (!way.isEmpty()) {
                Vec3 wp = way.head();
                double dx = wp.x - mob.getX();
                double dz = wp.z - mob.getZ();
                float want = (float) (Mth.atan2(dz, dx) * 57.29578) - 90;
                float turn = Mth.wrapDegrees(want - heading);
                heading += Mth.clamp(turn, -12, 12);
                if (Math.abs(turn) > 60) { // too sharp to walk: it would circle the point instead of reaching it
                    mob.getMoveControl().setWantedPosition(mob.getX(), mob.getY(), mob.getZ(), 0);
                    mob.setYRot(heading);
                    mob.yBodyRot = heading;
                    return;
                }
                way.watch(mob, speed);
                if (way.isEmpty()) return;
                double rad = heading * Mth.DEG_TO_RAD;
                double y = !Double.isNaN(wp.y) && wp.y > mob.getY() + 0.6 ? wp.y : mob.getY();
                // the move control alone does not jump for a point this far ahead
                if (y > mob.getY() && mob.horizontalCollision && mob.onGround()) mob.getJumpControl().jump();
                mob.getMoveControl().setWantedPosition(mob.getX() - Math.sin(rad) * 1.5, y,
                        mob.getZ() + Math.cos(rad) * 1.5, speed);
                return;
            }
        }
        if (moving) {
            moving = false;
            mob.getMoveControl().setWantedPosition(mob.getX(), mob.getY(), mob.getZ(), 0);
        }
        if (facing != null) {
            heading += Mth.clamp(Mth.wrapDegrees(facing - heading), -9, 9);
            mob.setYRot(heading);
            mob.yBodyRot = heading;
            mob.yHeadRot = heading;
        }
        Vec3 target = lookEntity != null ? lookEntity.getEyePosition() : look;
        if (target != null) mob.getLookControl().setLookAt(target.x, target.y, target.z);
    }
}
