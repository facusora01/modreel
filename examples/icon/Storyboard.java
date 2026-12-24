package story.film;

import java.util.List;

import modreel.studio.Actor;
import modreel.studio.Prop;
import modreel.studio.Reel;
import modreel.studio.Shot;
import modreel.studio.Stage;
import net.minecraft.core.BlockPos;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.phys.Vec3;

/** The modreel icon: the filming of a sword fight. The set is to the north, the crew and our lens to the south. */
public final class Storyboard implements Reel {
    @Override
    public BlockPos origin() {
        return new BlockPos(-776, 82, 248);
    }

    @Override
    public List<Shot> shots() {
        return List.of(new Shot("icon", 1, 9500, s -> {
            set(s);
            s.cam().at(0, 0, 3.9, 15, 0, 2.15, 0, 25).at(1, 0, 3.9, 15, 0, 2.15, 0, 25);
        }));
    }

    private static void set(Stage s) {
        s.flatten(-14, -10, 14, 16);
        // the stage and the castle wall behind it
        s.fill(-6, 0, -3, 5, 0, 0, Blocks.STONE_BRICKS.defaultBlockState());
        s.fill(-6, 1, -3, 5, 2, -3, Blocks.STONE_BRICKS.defaultBlockState());
        for (int x = -6; x <= 5; x += 2) s.set(x, 3, -3, Blocks.STONE_BRICKS.defaultBlockState());

        knight(s, "Guard", 1.1, 1, -0.9, 90).lookAt(-0.9, 4.2, -0.9).offHand(new ItemStack(Items.SHIELD));
        Actor up = knight(s, "Knight", -0.9, 2.6, -0.9, 270).lookAt(1.1, 2, -0.9);
        up.setNoGravity(true);
        Vec3 air = up.position();
        for (int i = 0; i < 20; i++) s.at(i / 20.0, () -> { up.setDeltaMovement(Vec3.ZERO); up.setPos(air); });

        s.actor("Operator", false, -1.95, 0, 4.0, 230).lookAt(1.9, 1.7, 0.8);
        camera(new Prop(s, -1.3, 0, 3.45, 130));
        s.actor("Director", false, 1.9, 0, 3.6, 160).lookAt(0, 2.2, -0.9).sit(0.6);
        chair(new Prop(s, 1.9, 0, 3.6, 200));
        lamp(new Prop(s, 2.7, 1, -1.6, 290));
    }

    private static Actor knight(Stage s, String name, double x, double y, double z, float yaw) {
        return s.actor(name, false, x, y, z, yaw).hold(new ItemStack(Items.IRON_SWORD)).wear(new ItemStack(Items.IRON_HELMET),
                new ItemStack(Items.IRON_CHESTPLATE), new ItemStack(Items.CHAINMAIL_LEGGINGS), new ItemStack(Items.IRON_BOOTS));
    }

    private static void camera(Prop p) {
        Block k = Blocks.BLACK_CONCRETE, g = Blocks.GRAY_CONCRETE;
        p.box(k, -0.2, 1.3, -0.4, 0.4, 0.42, 0.8);                                                  // body
        p.box(g, -0.12, 1.38, 0.4, 0.24, 0.26, 0.2).box(k, -0.18, 1.32, 0.6, 0.36, 0.38, 0.1);      // lens
        for (double z : new double[] {-0.42, 0.06}) {                                              // reels
            p.box(k, -0.09, 1.74, z, 0.18, 0.36, 0.36).box(Blocks.LIGHT_GRAY_CONCRETE, -0.1, 1.84, z + 0.1, 0.2, 0.16, 0.16);
        }
        p.box(Blocks.REDSTONE_BLOCK, -0.215, 1.55, -0.33, 0.43, 0.09, 0.09);
        p.bar(g, 0.08, 0, 1.3, 0, 0, 0, 0.55).bar(g, 0.08, 0, 1.3, 0, -0.48, 0, -0.3).bar(g, 0.08, 0, 1.3, 0, 0.48, 0, -0.3);
    }

    private static void chair(Prop p) {
        Block w = Blocks.BIRCH_PLANKS, c = Blocks.BLACK_WOOL;
        p.box(c, -0.36, 0.5, -0.3, 0.72, 0.06, 0.6).box(c, -0.36, 0.85, -0.36, 0.72, 0.38, 0.05);    // canvas
        for (double x : new double[] {-0.42, 0.36}) {
            p.box(w, x, 0.5, -0.38, 0.06, 0.8, 0.06).box(w, x, 0.5, 0.28, 0.06, 0.3, 0.06).box(w, x, 0.78, -0.38, 0.06, 0.06, 0.74);
        }
        for (double z : new double[] {-0.34, 0.3}) p.bar(w, 0.06, -0.38, 0, z, 0.38, 0.52, z).bar(w, 0.06, 0.38, 0, z, -0.38, 0.52, z);
    }

    private static void lamp(Prop p) {
        Block k = Blocks.BLACK_CONCRETE;
        p.box(k, -0.4, 2.7, -0.2, 0.8, 0.6, 0.35).box(Blocks.SEA_LANTERN, -0.34, 2.76, 0.15, 0.68, 0.48, 0.03);
        p.bar(k, 0.08, 0, 2.7, 0, 0, 0.7, 0).bar(k, 0.06, 0, 0.8, 0, 0, 0, 0.5).bar(k, 0.06, 0, 0.8, 0, 0.45, 0, -0.3).bar(k, 0.06, 0, 0.8, 0, -0.45, 0, -0.3);
    }
}
