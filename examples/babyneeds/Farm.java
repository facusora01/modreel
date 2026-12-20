package com.babyneeds.film;

import com.babyneeds.AnimalState;
import com.babyneeds.GrowthStage;

import net.minecraft.core.Direction;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.animal.Animal;
import net.minecraft.world.level.block.BedBlock;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.CropBlock;
import net.minecraft.world.level.block.DoorBlock;
import net.minecraft.world.level.block.FarmBlock;
import net.minecraft.world.level.block.LanternBlock;
import net.minecraft.world.level.block.RotatedPillarBlock;
import net.minecraft.world.level.block.StairBlock;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BedPart;
import net.minecraft.world.level.block.state.properties.DoorHingeSide;
import net.minecraft.world.level.block.state.properties.DoubleBlockHalf;

/**
 * The one set every shot is filmed on. West to east: the green pasture, the worn-out pasture, the wallow,
 * the house with its double door facing the wallow. The vegetable patch is north of the wallow, the sty and
 * the hen run are south. The lawn north of the pastures is left empty for line-ups.
 */
final class Farm {

    /** Where the pig wallows, and the middle of the front door. */
    static final double WALLOW_X = 0.5, WALLOW_Z = -1.0, DOOR_X = 6.5, DOOR_Z = 0.0;

    private Farm() {
    }

    static void build(Stage s) {
        s.flatten(-27, -18, 22, 18);
        pasture(s);
        wallow(s);
        house(s);
        garden(s);
        pens(s);
        meadow(s);
    }

    private static BlockState b(Block block) {
        return block.defaultBlockState();
    }

    private static void fence(Stage s, int x1, int z1, int x2, int z2) {
        for (int x = x1; x <= x2; x++) {
            s.set(x, 0, z1, b(Blocks.OAK_FENCE));
            s.set(x, 0, z2, b(Blocks.OAK_FENCE));
        }
        for (int z = z1; z <= z2; z++) {
            s.set(x1, 0, z, b(Blocks.OAK_FENCE));
            s.set(x2, 0, z, b(Blocks.OAK_FENCE));
        }
        for (int x : new int[] {x1, x2}) {
            for (int z : new int[] {z1, z2}) {
                s.set(x, 0, z, b(Blocks.STRIPPED_OAK_LOG));
                s.set(x, 1, z, b(Blocks.LANTERN));
            }
        }
    }

    private static void pasture(Stage s) {
        fence(s, -25, -8, -16, 4);
        fence(s, -16, -8, -7, 4);
        s.fill(-15, -1, -7, -8, -1, 3, b(Blocks.DIRT));
        // a few clumps the herd has not reached, and ground it has ruined
        for (int[] p : new int[][] {{-14, -6}, {-9, 2}, {-10, 2}}) s.set(p[0], -1, p[1], b(Blocks.GRASS_BLOCK));
        for (int[] p : new int[][] {{-12, -3}, {-11, -3}, {-12, -2}, {-11, -1}, {-10, -2}, {-13, 0}, {-12, 0}}) {
            s.set(p[0], -1, p[1], b(Blocks.COARSE_DIRT));
        }
    }

    private static void wallow(Stage s) {
        int[][] rows = {{-4, -1, 1}, {-3, -2, 2}, {-2, -2, 3}, {-1, -2, 3}, {0, -2, 2}, {1, -1, 1}};
        for (int[] r : rows) s.fill(r[1], -1, r[0], r[2], -1, r[0], b(Blocks.MUD));
        for (int x = 4; x <= 5; x++) s.fill(x, -1, -1, x, -1, 0, b(Blocks.DIRT_PATH));
        s.fill(5, -1, -6, 5, -1, -2, b(Blocks.DIRT_PATH));
        s.fill(-7, -1, -6, 5, -1, -6, b(Blocks.DIRT_PATH));
    }

    private static void house(Stage s) {
        BlockState wall = b(Blocks.STRIPPED_OAK_WOOD);
        BlockState log = b(Blocks.DARK_OAK_LOG);
        s.fill(6, -1, -5, 16, -1, 4, b(Blocks.BIRCH_PLANKS));
        s.fill(6, 0, -5, 16, 3, 4, wall);
        s.fill(6, 0, -5, 16, 0, 4, b(Blocks.COBBLESTONE));
        for (int x : new int[] {6, 16}) for (int z : new int[] {-5, 4}) s.fill(x, 0, z, x, 3, z, log);
        s.fill(7, 0, -4, 15, 3, 3, b(Blocks.AIR));
        // gables and roof, the ridge runs east to west
        for (int i = 0; i <= 5; i++) {
            if (i > 0) {
                s.fill(6, 3 + i - 1, -6 + i, 6, 3 + i - 1, 5 - i, wall);
                s.fill(16, 3 + i - 1, -6 + i, 16, 3 + i - 1, 5 - i, wall);
            }
            for (int x = 5; x <= 17; x++) {
                s.set(x, 3 + i, -6 + i, b(Blocks.DARK_OAK_STAIRS).setValue(StairBlock.FACING, Direction.SOUTH));
                s.set(x, 3 + i, 5 - i, b(Blocks.DARK_OAK_STAIRS).setValue(StairBlock.FACING, Direction.NORTH));
            }
        }
        for (int x = 7; x <= 15; x += 4) {
            s.fill(x, 3, -4, x, 3, 3, log.setValue(RotatedPillarBlock.AXIS, Direction.Axis.Z));
        }
        // windows
        for (int x : new int[] {9, 10, 12, 13}) for (int z : new int[] {-5, 4}) s.fill(x, 1, z, x, 2, z, b(Blocks.GLASS));
        s.fill(16, 1, -1, 16, 2, 1, b(Blocks.GLASS));
        s.set(6, 1, -3, b(Blocks.GLASS));
        s.set(6, 1, 2, b(Blocks.GLASS));
        s.set(6, 4, -1, b(Blocks.GLASS));
        s.set(6, 4, 0, b(Blocks.GLASS));
        door(s, true);
        // furniture
        s.set(14, 0, 0, b(Blocks.WHITE_BED).setValue(BedBlock.FACING, Direction.EAST).setValue(BedBlock.PART, BedPart.FOOT));
        s.set(15, 0, 0, b(Blocks.WHITE_BED).setValue(BedBlock.FACING, Direction.EAST).setValue(BedBlock.PART, BedPart.HEAD));
        // a block away from the bed, or the pig steps up on them when it turns round
        s.set(15, 0, 2, b(Blocks.BARREL));
        s.set(15, 0, -2, b(Blocks.BARREL));
        s.set(15, 1, -2, b(Blocks.LANTERN));
        s.fill(13, 0, -4, 15, 2, -4, b(Blocks.BOOKSHELF));
        s.set(8, 0, 3, b(Blocks.CRAFTING_TABLE));
        s.set(9, 0, 3, b(Blocks.FURNACE).setValue(net.minecraft.world.level.block.FurnaceBlock.FACING, Direction.NORTH));
        s.set(7, 0, 3, b(Blocks.BARREL));
        s.set(7, 0, -4, b(Blocks.HAY_BLOCK));
        s.set(7, 2, 0, b(Blocks.LANTERN).setValue(LanternBlock.HANGING, true));
        s.set(11, 2, 0, b(Blocks.LANTERN).setValue(LanternBlock.HANGING, true));
        s.set(5, 0, -3, b(Blocks.POTTED_AZALEA));
        s.set(5, 0, 2, b(Blocks.COMPOSTER));
    }

    static void door(Stage s, boolean open) {
        for (int z = -1; z <= 0; z++) {
            for (DoubleBlockHalf half : DoubleBlockHalf.values()) {
                s.set(6, half == DoubleBlockHalf.LOWER ? 0 : 1, z, b(Blocks.SPRUCE_DOOR)
                        .setValue(DoorBlock.FACING, Direction.EAST).setValue(DoorBlock.OPEN, open)
                        .setValue(DoorBlock.HINGE, z == -1 ? DoorHingeSide.LEFT : DoorHingeSide.RIGHT)
                        .setValue(DoorBlock.HALF, half));
            }
        }
    }

    private static void garden(Stage s) {
        s.fill(-1, -1, -11, 5, -1, -8, b(Blocks.FARMLAND).setValue(FarmBlock.MOISTURE, 7));
        s.fill(2, -1, -11, 2, -1, -8, b(Blocks.WATER));
        for (int z = -11; z <= -8; z++) {
            for (int x : new int[] {-1, 0, 1, 3, 4, 5}) {
                Block crop = x < 2 ? Blocks.WHEAT : Blocks.CARROTS;
                s.set(x, 0, z, b(crop).setValue(CropBlock.AGE, Math.floorMod(x * 3 + z * 5, 4) + 4));
            }
        }
        s.set(6, 0, -8, b(Blocks.HAY_BLOCK));
        s.set(7, 0, -8, b(Blocks.HAY_BLOCK));
        s.set(6, 1, -8, b(Blocks.HAY_BLOCK));
    }

    private static void pens(Stage s) {
        // sty
        fence(s, -6, 6, 3, 14);
        s.fill(-5, -1, 7, 2, -1, 13, b(Blocks.COARSE_DIRT));
        s.fill(-4, -1, 8, -1, -1, 10, b(Blocks.MUD));
        // hen run
        fence(s, 6, 8, 15, 15);
        s.fill(12, 0, 12, 14, 1, 14, b(Blocks.SPRUCE_PLANKS));
        s.fill(12, 0, 12, 12, 0, 13, b(Blocks.AIR));
        s.fill(12, 2, 12, 14, 2, 14, b(Blocks.SPRUCE_SLAB));
        s.set(8, 0, 13, b(Blocks.HAY_BLOCK));
    }

    /** Loose grass and flowers, thick in the green pasture and nowhere anything has to walk in close-up. */
    private static void meadow(Stage s) {
        java.util.Random r = new java.util.Random(7);
        for (int x = -27; x <= 22; x++) {
            for (int z = -18; z <= 18; z++) {
                boolean green = x > -25 && x < -16 && z > -8 && z < 4;
                boolean lawn = z < -9 && z > -17 && x < -3;
                // clear where the cameras stand: the front of the pasture, the hen run, beside the wallow
                boolean open = green && z < -3 || x > 5 && x < 16 && z > 5 && z < 16 || x > -8 && x < 6 && z > -8 && z < 8;
                double odds = green ? 0.3 : lawn ? 0.02 : 0.14;
                if (r.nextDouble() > odds || open) continue;
                net.minecraft.core.BlockPos p = Film.ORIGIN.offset(x, 0, z);
                if (!s.level.getBlockState(p).isAir() || !s.level.getBlockState(p.below()).is(Blocks.GRASS_BLOCK)) continue;
                double k = r.nextDouble();
                s.set(x, 0, z, b(k < (lawn ? 0 : 0.82) ? Blocks.GRASS : k < 0.9 ? Blocks.DANDELION : k < 0.95 ? Blocks.OXEYE_DAISY : Blocks.CORNFLOWER));
            }
        }
    }

    // ------------------------------------------------------------------ extras

    static <T extends Animal> T fed(T a) {
        AnimalState.setNutrition(a, 95);
        return a;
    }

    static <T extends Animal> T milky(T a) {
        fed(a);
        AnimalState.refreshLactation(a);
        AnimalState.setMilk(a, 100);
        return a;
    }

    static <T extends Animal> T child(T a, Animal mother) {
        AnimalState.setMother(a, mother.getUUID());
        return a;
    }

    /** The animals in the background, living their lives. Skipped where a shot stages that pen itself. */
    static void extras(Stage s, boolean cows, boolean pigs, boolean hens) {
        if (cows) {
            Animal m = milky(s.animal(EntityType.COW, -21, 0, -3, 60, GrowthStage.ADULT));
            child(fed(s.animal(EntityType.COW, -20, 0, -1, 60, GrowthStage.BABY)), m);
            fed(s.animal(EntityType.SHEEP, -19, 0, 1, 200, GrowthStage.ADULT));
            fed(s.animal(EntityType.SHEEP, -23, 0, 1, 120, GrowthStage.JUVENILE));
            fed(s.animal(EntityType.COW, -11, 0, -4, 160, GrowthStage.ADULT));
        }
        if (pigs) {
            Animal sow = milky(s.animal(EntityType.PIG, -2, 0, 11, 90, GrowthStage.ADULT));
            for (int i = 0; i < 3; i++) child(fed(s.animal(EntityType.PIG, 0, 0, 10 + i, 90, GrowthStage.BABY)), sow);
        }
        if (hens) {
            for (int i = 0; i < 4; i++) fed(s.animal(EntityType.CHICKEN, 8 + i, 0, 10 + i % 3, 90 * i, GrowthStage.ADULT));
        }
    }
}
