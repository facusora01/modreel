package story.film;

import java.util.List;

import modreel.studio.Actor;
import modreel.studio.Film;
import modreel.studio.Puppet;
import modreel.studio.Reel;
import modreel.studio.Shot;
import modreel.studio.Stage;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.SimpleContainer;
import net.minecraft.world.SimpleMenuProvider;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.animal.Cat;
import net.minecraft.world.entity.monster.Zombie;
import net.minecraft.world.inventory.ChestMenu;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.block.BedBlock;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.DoorBlock;
import net.minecraft.world.level.block.IronBarsBlock;
import net.minecraft.world.level.block.StairBlock;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BedPart;
import net.minecraft.world.level.block.state.properties.DoubleBlockHalf;
import net.minecraft.world.phys.Vec3;

/**
 * "The last lamp": a short film with no mod, and the clips of the modreel README.
 * A keeper sees the farthest lamp go out in the storm, and goes to find out why.
 */
public final class Storyboard implements Reel {
    private static final long MORNING = 1200;
    private static final long NOON = 4000;
    private static final long SUNSET = 12000;
    private static final long DUSK = 13000;
    private static final long NIGHT = 14000;
    private static final int[] LAMPS = {-5, 1, 7, 13};

    @Override
    public BlockPos origin() {
        return new BlockPos(-776, 82, 248);
    }

    @Override
    public List<Shot> shots() {
        return List.of(place(), door(), walk(), flash(), cat(), hands(), dawn(),
                epic(), sad(), horror(), calm(), reel(), fight(), chest(), camp());
    }

    // ------------------------------------------------------------------ the place

    private static BlockState of(Block b) {
        return b.defaultBlockState();
    }

    private static void lamp(Stage s, int x, boolean lit) {
        s.set(x, 2, 2, of(lit ? Blocks.SHROOMLIGHT : Blocks.REDSTONE_LAMP)); // a lit lamp with no power would go out
    }

    /** A cabin at the west end of a path, and a lamp every six blocks. */
    private static void set(Stage s) {
        s.flatten(-20, -9, 20, 9);
        for (int x = -7; x <= 16; x++) for (int z = -1; z <= 0; z++) s.set(x, -1, z, of(Blocks.DIRT_PATH));
        for (int x : LAMPS) {
            s.set(x, 0, 2, of(Blocks.SPRUCE_FENCE));
            s.set(x, 1, 2, of(Blocks.SPRUCE_FENCE));
            lamp(s, x, true);
            s.set(x, 3, 2, of(Blocks.SPRUCE_SLAB));
        }
        BlockState wall = of(Blocks.SPRUCE_PLANKS);
        s.fill(-16, -1, -3, -10, -1, 3, of(Blocks.OAK_PLANKS));
        s.fill(-16, 0, -3, -10, 3, 3, wall);
        s.fill(-15, 0, -2, -11, 3, 2, of(Blocks.AIR));
        for (int x : new int[] {-16, -10}) for (int z : new int[] {-3, 3}) s.fill(x, 0, z, x, 3, z, of(Blocks.STRIPPED_SPRUCE_LOG));
        for (int i = 0; i < 4; i++) {
            for (int x = -17; x <= -9; x++) {
                s.set(x, 3 + i, 4 - i, of(Blocks.DARK_OAK_STAIRS).setValue(StairBlock.FACING, Direction.NORTH));
                s.set(x, 3 + i, i - 4, of(Blocks.DARK_OAK_STAIRS).setValue(StairBlock.FACING, Direction.SOUTH));
            }
            for (int x : new int[] {-16, -10}) for (int z = i - 3; z <= 3 - i; z++) if (i > 0) s.set(x, 3 + i, z, wall);
        }
        for (int x = -17; x <= -9; x++) s.set(x, 7, 0, of(Blocks.DARK_OAK_SLAB));
        BlockState paneZ = of(Blocks.GLASS_PANE).setValue(IronBarsBlock.NORTH, true).setValue(IronBarsBlock.SOUTH, true);
        BlockState paneX = of(Blocks.GLASS_PANE).setValue(IronBarsBlock.EAST, true).setValue(IronBarsBlock.WEST, true);
        for (int z : new int[] {-2, 2}) s.set(-10, 1, z, paneZ);
        for (int x : new int[] {-14, -13, -12}) s.set(x, 1, 3, paneX);
        s.set(-13, 3, 0, of(Blocks.GLOWSTONE));
        s.set(-12, 0, 2, of(Blocks.LANTERN));
        doorway(s, false);
        s.fill(-9, -1, -2, -8, -1, 3, of(Blocks.SPRUCE_PLANKS));
        s.fill(-9, 0, 1, -9, 0, 2, of(Blocks.SPRUCE_SLAB)); // a bench
        s.set(-9, 0, 3, of(Blocks.BARREL));
        s.set(-9, 1, 3, of(Blocks.LANTERN));
        s.set(-8, 0, -4, of(Blocks.HAY_BLOCK));
        s.set(-9, 0, -4, of(Blocks.HAY_BLOCK));
        s.set(-9, 1, -4, of(Blocks.HAY_BLOCK));
        int[][] grass = {{-4, 4}, {-2, 6}, {3, 5}, {5, 4}, {9, 5}, {11, 6}, {-3, -4}, {10, -5}, {14, -4}, {15, 5}, {0, 7}, {17, 5}};
        for (int[] g : grass) s.set(g[0], 0, g[1], of(Blocks.GRASS));
        for (int[] g : new int[][] {{4, 6}, {-1, -5}, {12, 5}}) s.set(g[0], 0, g[1], of(Blocks.OXEYE_DAISY));
    }

    private static void doorway(Stage s, boolean open) {
        BlockState d = of(Blocks.SPRUCE_DOOR).setValue(DoorBlock.FACING, Direction.WEST).setValue(DoorBlock.OPEN, open);
        s.set(-10, 0, 0, d);
        s.set(-10, 1, 0, d.setValue(DoorBlock.HALF, DoubleBlockHalf.UPPER));
    }

    private static Actor ana(Stage s, double x, double y, double z, float yaw) {
        return s.actor("Ana", true, x, y, z, yaw).skin("ana.png").hold(new ItemStack(Items.LANTERN));
    }

    private static Puppet kitten(Stage s, double x, double z, float yaw) {
        Cat c = s.mob(EntityType.CAT, x, 0, z, yaw);
        c.setVariant(BuiltInRegistries.CAT_VARIANT.get(new ResourceLocation("red")));
        c.setInSittingPose(true);
        return s.puppet(c);
    }

    private static Vec3 p(double x, double z) {
        return new Vec3(x, 0, z);
    }

    // ------------------------------------------------------------------ the short film

    /** The path from the far end. The farthest lamp, close to the lens, goes out. */
    private static Shot place() {
        return new Shot("place", 7, DUSK, s -> {
            set(s);
            s.at(4.6, () -> lamp(s, 13, false));
            s.cam().at(0, 20, 1.2, -1.7, 2, 2.3, 0.8, 46).at(7, 19, 2.0, -1.5, 2, 2.1, 0.9, 43);
        }).thunder();
    }

    /** The door opens and she comes out on the porch. */
    private static Shot door() {
        return new Shot("door", 5, DUSK, s -> {
            set(s);
            lamp(s, 13, false);
            Actor ana = ana(s, -12, 0, 0.5, 270);
            s.at(0.6, () -> doorway(s, true));
            s.at(1.0, () -> ana.walkTo(-8.2, 0.5, 0.55));
            s.at(3.4, () -> ana.lookAt(13, 2, 2));
            s.cam().at(0, -3.6, 1.5, -2.6, -9.6, 1.4, 0.5, 44).at(5, -4.6, 1.5, -1.9, -8.6, 1.6, 0.5, 38);
        }).thunder();
    }

    /** She walks from light to light. */
    private static Shot walk() {
        return new Shot("walk", 6, NIGHT, s -> {
            set(s);
            lamp(s, 13, false);
            Actor ana = ana(s, -4, 0, 0, 270);
            s.at(0.1, () -> ana.walkTo(9, 0, 0.6));
            s.cam().at(0, 1.5, 1.1, -3.4, -3, 1.2, 0, 50).at(6, 11, 1.3, -3.0, 7, 1.2, 0, 46)
                    .follow(ana, -0.3, 0.6, 0, 6);
        }).thunder();
    }

    /** Behind her: the dark lamp. Lightning shows that something sits under it. */
    private static Shot flash() {
        return new Shot("flash", 4.5, NIGHT, s -> {
            set(s);
            lamp(s, 13, false);
            Actor ana = ana(s, 9.5, 0, -0.2, 270);
            ana.lookAt(13, 1, 1.2);
            kitten(s, 13.2, 0.9, 90).lookAt(ana);
            s.at(1.9, () -> s.lightning(30, 0, 6.5));
            s.at(2.2, () -> s.lightning(36, 0, 4));
            s.cam().at(0, 7.0, 1.7, -2.1, 13, 1.1, 1.2, 42).at(4.5, 7.4, 1.6, -1.9, 13, 0.8, 1.0, 35);
        }).thunder();
    }

    /** It is a small wet cat, and it looks straight at us. */
    private static Shot cat() {
        return new Shot("cat", 4, NIGHT, s -> {
            set(s);
            lamp(s, 13, false);
            kitten(s, 13.2, 0.9, 90).lookAt(9.5, 0.9, 0.2);
            s.set(9, 0, 3, of(Blocks.LANTERN));
            s.set(10, 0, -2, of(Blocks.LANTERN));
            s.cam().at(0, 10.2, 0.55, 0.3, 13.2, 0.45, 0.9, 34).at(4, 10.9, 0.5, 0.45, 13.2, 0.45, 0.9, 30);
        }).thunder();
    }

    /** She crouches, puts the lantern down and waits. The cat comes. */
    private static Shot hands() {
        return new Shot("hands", 5.5, NIGHT, s -> {
            set(s);
            lamp(s, 13, false);
            Actor ana = ana(s, 10, 0, 0.3, 270);
            Puppet cat = kitten(s, 13.6, 0.7, 90);
            ana.lookAt(cat.mob);
            cat.lookAt(ana);
            s.at(0.8, () -> ana.crouch(true));
            s.at(1.5, () -> {
                ana.hold(ItemStack.EMPTY).swing();
                s.set(10, 0, 1, of(Blocks.LANTERN));
            });
            s.at(2.6, () -> {
                ((Cat) cat.mob).setInSittingPose(false);
                cat.walkTo(11.1, 0.35, 0.6);
            });
            s.cam().at(0, 12.0, 0.8, -3.6, 11.6, 0.7, 0.5, 42).at(5.5, 11.4, 0.8, -3.0, 11.0, 0.75, 0.4, 38);
        }).thunder();
    }

    /** Morning. The lamp is lit again, and nobody is alone on the porch. */
    private static Shot dawn() {
        return new Shot("dawn", 7, 600, s -> {
            set(s);
            Actor ana = ana(s, -8.4, 0, 1.6, 270).hold(ItemStack.EMPTY).sit(0.5);
            Puppet cat = kitten(s, -7.3, 2.7, 270);
            s.at(2.5, () -> ana.lookAt(cat.mob));
            s.at(3.4, () -> cat.lookAt(ana));
            s.cam().at(0, -4.2, 1.0, 0.2, -8.2, 0.95, 2.0, 40).at(7, -1.8, 1.8, -2.4, -8.2, 1.5, 1.4, 46);
        });
    }

    // ------------------------------------------------------------------ one scene, four feelings

    private static Actor lone(Stage s) {
        set(s);
        Actor ana = ana(s, 4, 0, -0.3, 270);
        ana.lookAt(20, 2, -0.3);
        return ana;
    }

    private static Shot epic() {
        return new Shot("epic", 4, SUNSET, s -> {
            Actor ana = lone(s);
            ana.hold(new ItemStack(Items.IRON_SWORD)).lookAt(-20, 3, -0.3);
            s.cam().at(0, 1.6, 0.35, -1.7, 4, 1.5, -0.3, 50).at(4, 1.2, 0.9, 0.9, 4, 1.7, -0.3, 44);
        });
    }

    private static Shot sad() {
        return new Shot("sad", 4, 11000, s -> {
            Actor ana = lone(s);
            ana.hold(ItemStack.EMPTY).lookAt(6, 0, -0.3);
            s.cam().at(0, 8, 1.8, -5, 4, 1.2, 0, 40).at(4, 9.6, 2.5, -6.8, 4, 1.2, 0, 42);
        }).rain();
    }

    private static Shot horror() {
        return new Shot("horror", 4, NIGHT, s -> {
            Actor ana = lone(s);
            ana.lookAt(9, 1.5, -2);
            Puppet z = s.puppet(s.mob(EntityType.ENDERMAN, -2.5, 0, -2.6, 270));
            z.lookAt(ana);
            s.at(1.6, () -> lamp(s, 1, false));
            s.cam().at(0, 8.4, 1.5, -1.5, 3, 1.6, -0.9, 42).at(4, 7.7, 1.5, -1.5, 2.6, 1.6, -1.0, 38).handheld(0.02);
        });
    }

    private static Shot calm() {
        return new Shot("calm", 4, MORNING, s -> {
            Actor ana = lone(s);
            s.at(0.1, () -> ana.walkTo(8, -0.3, 0.35));
            s.puppet(s.mob(EntityType.SHEEP, 9, 0, 4, 200));
            s.puppet(s.mob(EntityType.SHEEP, 1, 0, 5, 120));
            s.cam().at(0, 9, 2.0, -8, 4.5, 1.3, 0, 46).at(4, 10.5, 2.0, -7.6, 6.5, 1.3, 0, 46);
        });
    }

    // ------------------------------------------------------------------ clips for the README

    /** Vertical: he shows his cake to the camera, and a creeper looks over his shoulder. */
    private static Shot reel() {
        return new Shot("reel", 6.5, NOON, s -> {
            set(s);
            Actor steve = s.actor("Steve", false, 4, 0, -2.6, 180).hold(new ItemStack(Items.CAKE));
            steve.lookAt(4.1, 1.5, -8);
            Puppet creeper = s.puppet(s.mob(EntityType.CREEPER, 4.4, 0, 4.4, 180));
            s.at(0.4, () -> creeper.walkTo(4.75, -1.35, 0.55));
            s.at(4.0, () -> creeper.lookAt(steve));
            s.at(4.6, () -> steve.lookAt(creeper.mob));
            s.cam().at(0, 4.3, 1.5, -7.4, 4.3, 1.2, -2.4, 52).at(6.5, 4.4, 1.5, -6.2, 4.45, 1.3, -2.4, 48);
        });
    }

    /** Names and the HUD of an actor. */
    private static Shot fight() {
        return new Shot("fight", 5, SUNSET, s -> {
            set(s);
            Actor ana = ana(s, 3.2, 0, -0.5, 270).hold(new ItemStack(Items.IRON_SWORD));
            ana.wear(new ItemStack(Items.IRON_CHESTPLATE), new ItemStack(Items.IRON_BOOTS));
            ana.offHand(new ItemStack(Items.SHIELD));
            ana.getInventory().setItem(1, new ItemStack(Items.BREAD, 12));
            ana.getInventory().setItem(2, new ItemStack(Items.LANTERN, 3));
            Zombie zombie = s.mob(EntityType.ZOMBIE, 8, 0, -0.5, 90);
            zombie.setBaby(false);
            zombie.setItemSlot(EquipmentSlot.HEAD, new ItemStack(Items.CHAINMAIL_HELMET));
            zombie.setCustomName(Component.literal("The Night Guard  Lv. 12"));
            zombie.setCustomNameVisible(true);
            Puppet z = s.puppet(zombie);
            z.lookAt(ana);
            ana.lookAt(zombie);
            s.hudOf(ana);
            s.at(0.2, () -> z.walkTo(5, -0.5, 0.9));
            s.at(2.0, () -> {
                zombie.swing(net.minecraft.world.InteractionHand.MAIN_HAND);
                ana.hurt(s.level.damageSources().mobAttack(zombie), 7);
            });
            s.at(3.0, () -> ana.hit(zombie));
            s.cam().at(0, 5.4, 3.7, -5.6, 5.2, 1.1, -0.5, 48).at(5, 4.2, 3.5, -5.6, 3.8, 1.1, -0.5, 46); // from above: the names fall on the grass, not on the sky
        }).names().hud();
    }

    /** A menu with a tooltip. */
    private static Shot chest() {
        return new Shot("chest", 3.5, MORNING, s -> {
            set(s);
            SimpleContainer box = new SimpleContainer(27);
            box.setItem(4, new ItemStack(Items.LANTERN, 4));
            box.setItem(12, new ItemStack(Items.COD, 9));
            box.setItem(13, new ItemStack(Items.MUSIC_DISC_CAT));
            box.setItem(14, new ItemStack(Items.YELLOW_WOOL, 7));
            s.set(4, 0, 1, of(Blocks.CHEST));
            Actor ana = ana(s, 4, 0, -0.6, 0);
            ana.lookAt(4.5, 0.5, 1.5);
            s.at(0.8, () -> s.menu(new SimpleMenuProvider((id, inv, pl) -> ChestMenu.threeRows(id, inv, box), Component.literal("Ana's chest"))));
            s.at(1.7, () -> s.mouse(240, 92));
            s.cam().at(0, 6.6, 1.8, -2.6, 4.4, 0.9, 0.6, 46).at(3.5, 6.3, 1.7, -2.3, 4.4, 0.9, 0.6, 44);
        });
    }

    /** Around a fire: sit, lie down, sleep. */
    private static Shot camp() {
        return new Shot("camp", 5, 12600, s -> {
            set(s);
            s.set(4, 0, -4, of(Blocks.CAMPFIRE));
            s.fill(1, 0, -5, 1, 0, -4, of(Blocks.SPRUCE_LOG).setValue(net.minecraft.world.level.block.RotatedPillarBlock.AXIS, Direction.Axis.Z));
            BlockState bed = of(Blocks.RED_BED).setValue(BedBlock.FACING, Direction.EAST);
            s.set(6, 0, -3, bed.setValue(BedBlock.PART, BedPart.FOOT));
            s.set(7, 0, -3, bed.setValue(BedBlock.PART, BedPart.HEAD));
            Actor ana = ana(s, 2.3, 0, -4.2, 270).hold(new ItemStack(Items.COOKED_COD)).sit(0.0);
            Actor guard = s.actor("Bruno", false, 6.4, 0, -5.6, 90)
                    .wear(new ItemStack(Items.IRON_CHESTPLATE), new ItemStack(Items.IRON_LEGGINGS)).lie();
            s.actor("Mika", true, 6, 0, -2, 90).sleep(7, 0, -3);
            Puppet cat = kitten(s, 3.0, -2.9, 180);
            cat.lookAt(ana);
            s.at(1.5, () -> ana.lookAt(cat.mob));
            s.at(2.6, ana::swing);
            s.cam().at(0, 5.6, 1.7, -9.4, 4.2, 0.7, -3.4, 46).at(5, 3.6, 1.5, -9.0, 4.2, 0.7, -3.4, 44);
        });
    }
}
