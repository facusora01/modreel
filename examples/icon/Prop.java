package modreel.studio;

import net.minecraft.nbt.CompoundTag;
import net.minecraft.nbt.FloatTag;
import net.minecraft.nbt.ListTag;
import net.minecraft.nbt.NbtUtils;
import net.minecraft.world.entity.Display;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.phys.Vec3;
import org.joml.Quaternionf;
import org.joml.Vector3f;

/**
 * A small object made of scaled blocks (block displays). Its front is +z, turned by yaw degrees around y.
 * In the package of the engine because the stage removes every entity that is not in Stage.mine.
 */
public final class Prop {
    private final Stage s;
    private final Vec3 at;
    private final Quaternionf turn;

    public Prop(Stage s, double x, double y, double z, double yaw) {
        this.s = s;
        at = Film.abs(x, y, z);
        turn = new Quaternionf().rotateY((float) Math.toRadians(yaw));
    }

    /** A box with its lowest corner at x, y, z. */
    public Prop box(Block b, double x, double y, double z, double w, double h, double d) {
        return put(b, turn.transform(new Vector3f((float) x, (float) y, (float) z)), turn, w, h, d);
    }

    /** A thin square bar from one point to another. */
    public Prop bar(Block b, double t, double x1, double y1, double z1, double x2, double y2, double z2) {
        Vector3f dir = new Vector3f((float) (x2 - x1), (float) (y2 - y1), (float) (z2 - z1));
        Quaternionf q = new Quaternionf(turn).mul(new Quaternionf().rotationTo(new Vector3f(0, 1, 0), new Vector3f(dir).normalize()));
        Vector3f p = turn.transform(new Vector3f((float) x1, (float) y1, (float) z1))
                .add(q.transform(new Vector3f((float) -t / 2, 0, (float) -t / 2)));
        return put(b, p, q, t, dir.length(), t);
    }

    private Prop put(Block b, Vector3f p, Quaternionf q, double w, double h, double d) {
        CompoundTag t = new CompoundTag(), tf = new CompoundTag();
        tf.put("translation", list(p.x, p.y, p.z));
        tf.put("left_rotation", list(q.x, q.y, q.z, q.w));
        tf.put("scale", list((float) w, (float) h, (float) d));
        tf.put("right_rotation", list(0, 0, 0, 1));
        t.put("transformation", tf);
        t.put("block_state", NbtUtils.writeBlockState(b.defaultBlockState()));
        Display.BlockDisplay e = EntityType.BLOCK_DISPLAY.create(s.level);
        e.load(t);
        e.moveTo(at.x, at.y, at.z, 0, 0);
        s.mine.add(e.getUUID());
        s.level.addFreshEntity(e);
        return this;
    }

    private static ListTag list(float... v) {
        ListTag l = new ListTag();
        for (float f : v) l.add(FloatTag.valueOf(f));
        return l;
    }
}
