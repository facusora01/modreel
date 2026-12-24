package modreel.studio;

import java.util.ArrayList;
import java.util.List;

import net.minecraft.client.Minecraft;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.phys.Vec3;

/**
 * One continuous camera move per shot. Keyframes are blended with cubic Hermite curves whose tangents come from
 * the neighbouring keys (C1 smooth, no corners), and with zero speed at the first and last key, so the move eases
 * in and out. The look target is a point that is blended like the position, then turned into yaw and pitch.
 */
public final class Cam {
    private record Key(double t, Vec3 pos, Vec3 look, double fov) {
    }

    private final List<Key> keys = new ArrayList<>();
    private double shake;
    private int followId = -1;
    private double followY;
    private double followSmooth;
    private double followFrom;
    private double followTo = Double.MAX_VALUE;
    // critically damped follow state
    private Vec3 smoothed;
    private Vec3 velocity = Vec3.ZERO;
    private int lastFrame = Integer.MIN_VALUE;

    /** A key at second t: camera at (x,y,z) looking at (lx,ly,lz) with this fov in degrees. Coordinates are relative to Film.ORIGIN. */
    public Cam at(double t, double x, double y, double z, double lx, double ly, double lz, double fov) {
        keys.add(new Key(t, Film.abs(x, y, z), Film.abs(lx, ly, lz), fov));
        keys.sort((a, b) -> Double.compare(a.t, b.t));
        return this;
    }

    /** Puts the camera back as it is now, so that a setup can run a second time on it. */
    Runnable snapshot() {
        List<Key> was = List.copyOf(keys);
        double wasShake = shake, y = followY, smooth = followSmooth, from = followFrom, to = followTo;
        int id = followId;
        return () -> {
            keys.clear();
            keys.addAll(was);
            shake = wasShake;
            followId = id;
            followY = y;
            followSmooth = smooth;
            followFrom = from;
            followTo = to;
            smoothed = null;
            velocity = Vec3.ZERO;
            lastFrame = Integer.MIN_VALUE;
        };
    }

    /** Subtle handheld wobble, amplitude in blocks (0.02 is about right). */
    public Cam handheld(double amplitude) {
        shake = amplitude;
        return this;
    }

    /**
     * From second 'from' to second 'to' the look target follows this entity (its eyes plus yOffset), eased with a
     * critically damped spring of the given time in seconds, instead of the keyed look points.
     */
    public Cam follow(Entity entity, double yOffset, double smoothSeconds, double from, double to) {
        followId = entity.getId();
        followY = yOffset;
        followSmooth = smoothSeconds;
        followFrom = from;
        followTo = to;
        return this;
    }

    public Cam follow(Entity entity, double yOffset, double smoothSeconds) {
        return follow(entity, yOffset, smoothSeconds, 0, Double.MAX_VALUE);
    }

    public Vec3 startPos() {
        return keys.get(0).pos;
    }

    /** Camera position at second t, with no look or follow work: for keeping the spectator near it. */
    public Vec3 posAt(double t) {
        return hermite(t, 0);
    }

    private Vec3 hermite(double t, int what) {
        int n = keys.size();
        t = Mth.clamp(t, keys.get(0).t, keys.get(n - 1).t);
        if (n == 1) return what == 0 ? keys.get(0).pos : keys.get(0).look;
        int i = 0;
        while (i < n - 2 && t > keys.get(i + 1).t) i++;
        Key a = keys.get(i);
        Key b = keys.get(i + 1);
        double h = b.t - a.t;
        double u = h <= 0 ? 1 : (t - a.t) / h;
        Vec3 pa = what == 0 ? a.pos : a.look;
        Vec3 pb = what == 0 ? b.pos : b.look;
        Vec3 ma = tangent(i, what).scale(h);
        Vec3 mb = tangent(i + 1, what).scale(h);
        double u2 = u * u;
        double u3 = u2 * u;
        return pa.scale(2 * u3 - 3 * u2 + 1).add(ma.scale(u3 - 2 * u2 + u))
                .add(pb.scale(-2 * u3 + 3 * u2)).add(mb.scale(u3 - u2));
    }

    private Vec3 tangent(int i, int what) {
        int n = keys.size();
        if (i == 0 || i == n - 1) return Vec3.ZERO;
        Key p = keys.get(i - 1);
        Key q = keys.get(i + 1);
        Vec3 d = (what == 0 ? q.pos.subtract(p.pos) : q.look.subtract(p.look));
        return d.scale(1.0 / (q.t - p.t));
    }

    private double fovAt(double t) {
        int n = keys.size();
        t = Mth.clamp(t, keys.get(0).t, keys.get(n - 1).t);
        if (n == 1) return keys.get(0).fov;
        int i = 0;
        while (i < n - 2 && t > keys.get(i + 1).t) i++;
        Key a = keys.get(i);
        Key b = keys.get(i + 1);
        double h = b.t - a.t;
        double u = h <= 0 ? 1 : (t - a.t) / h;
        double ma = tangentF(i) * h;
        double mb = tangentF(i + 1) * h;
        double u2 = u * u;
        double u3 = u2 * u;
        return a.fov * (2 * u3 - 3 * u2 + 1) + ma * (u3 - 2 * u2 + u) + b.fov * (-2 * u3 + 3 * u2) + mb * (u3 - u2);
    }

    private double tangentF(int i) {
        int n = keys.size();
        if (i == 0 || i == n - 1) return 0;
        return (keys.get(i + 1).fov - keys.get(i - 1).fov) / (keys.get(i + 1).t - keys.get(i - 1).t);
    }

    /** What the camera as declared looks at when the take starts. */
    Vec3 startLook() {
        return hermite(0, 1);
    }

    /** The pose for this frame. Call once per frame: the follow spring keeps state. */
    public Pose eval(double t, int frame, float partial) {
        Vec3 pos = hermite(t, 0);
        Vec3 look = hermite(t, 1);
        if (followId >= 0) {
            Vec3 want = look;
            Entity e = Minecraft.getInstance().level == null ? null : Minecraft.getInstance().level.getEntity(followId);
            if (e != null && t >= followFrom && t <= followTo) {
                want = e.getPosition(partial).add(0, e.getEyeHeight() + followY, 0);
            }
            if (smoothed == null) smoothed = want;
            if (frame != lastFrame) {
                lastFrame = frame;
                smoothed = damp(smoothed, want, 1.0 / Clock.fps);
            }
            look = smoothed;
        }
        if (shake > 0) {
            pos = pos.add(noise(t, 0.0), noise(t, 1.7), noise(t, 3.1));
            look = look.add(noise(t, 5.3), noise(t, 7.9), noise(t, 9.1));
        }
        double dx = look.x - pos.x;
        double dy = look.y - pos.y;
        double dz = look.z - pos.z;
        float yaw = (float) (Math.atan2(-dx, dz) * 180 / Math.PI);
        float pitch = (float) (-Math.atan2(dy, Math.sqrt(dx * dx + dz * dz)) * 180 / Math.PI);
        return new Pose(pos, yaw, pitch, (float) fovAt(t));
    }

    private double noise(double t, double seed) {
        return shake * (Math.sin(t * 1.3 + seed) * 0.6 + Math.sin(t * 2.9 + seed * 2.1) * 0.3 + Math.sin(t * 5.1 + seed * 0.7) * 0.1);
    }

    /** Critically damped spring towards target (Unity-style SmoothDamp). */
    private Vec3 damp(Vec3 cur, Vec3 target, double dt) {
        double omega = 2.0 / Math.max(followSmooth, 1e-3);
        double x = omega * dt;
        double exp = 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x);
        Vec3 change = cur.subtract(target);
        Vec3 temp = velocity.add(change.scale(omega)).scale(dt);
        velocity = velocity.subtract(temp.scale(omega)).scale(exp);
        return target.add(change.add(temp).scale(exp));
    }
}
