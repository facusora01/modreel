package com.babyneeds.film;

import java.util.List;

import com.babyneeds.AnimalState;
import com.babyneeds.GrowthStage;
import com.babyneeds.PigPose;

import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.animal.Animal;
import net.minecraft.world.entity.animal.Chicken;
import net.minecraft.world.entity.animal.Cow;
import net.minecraft.world.entity.animal.Pig;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.phys.Vec3;

/** The takes of the general video, in order. What each one is for: tools/film/GUION.md. */
public final class Storyboard {

    private static final long MORNING = 1200, NOON = 4000, AFTERNOON = 9800, GOLDEN = 11300, SUNSET = 12000;
    private static final double N = Double.NaN;

    private Storyboard() {
    }

    public static List<Shot> shots() {
        return List.of(open(), nurse(), graze(), grow(), check(), charge(), sow(), hen(), species(),
                wallow(), sneak(), floor(), bed(), caught(), stare(), end());
    }

    private static Vec3 p(double x, double z) {
        return new Vec3(x, N, z);
    }

    /** The pig of the story: caked in mud as soon as it has rolled. */
    private static Puppet hero(Stage s, double x, double z, float yaw, double mud) {
        Pig pig = Farm.fed(s.animal(EntityType.PIG, x, 0, z, yaw, GrowthStage.ADULT));
        AnimalState.setMuddiness(pig, mud);
        return s.puppet(pig);
    }

    // ------------------------------------------------------------------ the tutorial

    private static Shot open() {
        return new Shot("open", 7, MORNING, s -> {
            Farm.build(s);
            Farm.extras(s, true, true, true);
            Actor steve = s.actor("Steve", false, 8.5, 0, 0, 90);
            steve.hold(new ItemStack(Items.BUCKET));
            s.at(1.0, () -> steve.path(List.of(p(5, 0), p(5, -5.5), p(-6, -5.5)), 0.8));
            s.cam().at(0, -18, 14, -24, 0, 0, 0, 55).at(7, -9, 5, -17, 3, 1, -1, 50);
        });
    }

    private static Shot nurse() {
        return new Shot("nurse", 10, MORNING, s -> {
            Farm.build(s);
            Farm.extras(s, false, true, true);
            Cow mom = Farm.milky(s.animal(EntityType.COW, -20.5, 0, -2.5, 90, GrowthStage.ADULT));
            Cow calf = Farm.child(s.animal(EntityType.COW, -18, 0, -5, 30, GrowthStage.BABY), mom);
            AnimalState.setNutrition(calf, 30);
            Puppet m = s.puppet(mom);
            rest(calf, PigPose.BEDDED);
            s.at(0.8, () -> m.lookAt(calf));
            s.at(0.6, () -> AnimalState.setPoseTicks(calf, 1));
            s.cam().at(0, -17, 1.3, -7.4, -19, 0.6, -3.6, 48).at(10, -21.6, 1.3, -7, -19.8, 0.6, -3.2, 34);
        });
    }

    /** Filmed long and played fast: hungry cows strip a green pen next to one already worn out. */
    private static Shot graze() {
        return new Shot("graze", 48, NOON, s -> {
            Farm.build(s);
            Farm.extras(s, false, true, true);
            for (int i = 0; i < 10; i++) {
                Cow c = s.animal(EntityType.COW, -23.5 + (i % 5) * 1.6, 0, -5.5 + (i / 5) * 5, 70 * i, GrowthStage.ADULT);
                AnimalState.setNutrition(c, 5);
            }
            s.puppet(s.animal(EntityType.COW, -11.5, 0, -3, 140, GrowthStage.ADULT));
            s.cam().at(0, -22, 2.6, -11, -20.5, 0, -4, 50).at(48, -15.5, 9, -14.5, -15.5, 0, -2, 50);
        });
    }

    private static Shot grow() {
        return new Shot("grow", 9, MORNING, s -> {
            Farm.build(s);
            Farm.extras(s, true, true, true);
            GrowthStage[] stages = GrowthStage.values();
            // the camera looks south, so east is on the left: baby first
            double[] x = {-11.5, -13.6, -16.2, -19.4};
            for (int i = 0; i < stages.length; i++) {
                Cow c = Farm.fed(s.animal(EntityType.COW, x[i], 0, -11.5, 180, stages[i]));
                s.puppet(c).lookAt(x[i] - 0.6, 1, -18);
            }
            s.cam().at(0, -11, 1.0, -14.9, -11.7, 0.5, -11.5, 42).at(6, -18.6, 1.6, -16.4, -19, 0.8, -11.5, 45)
                    .at(9, -15.4, 2.3, -19.2, -15.4, 0.7, -11.5, 46);
        });
    }

    private static Shot check() {
        return new Shot("check", 6, MORNING, s -> {
            Farm.build(s);
            Farm.extras(s, false, true, true);
            Cow cow = Farm.milky(s.animal(EntityType.COW, -20, 0, -2.5, 200, GrowthStage.ADULT));
            Puppet c = s.puppet(cow);
            Actor alex = s.actor("Alex", true, -17.2, 0, -5.5, 60);
            alex.lookAt(cow);
            s.at(0.2, () -> alex.walkTo(-18.4, -3.9, 0.6));
            s.at(1.0, () -> c.lookAt(alex));
            s.at(1.8, () -> alex.lookAt(cow).crouch(true));
            s.at(2.6, () -> alex.interact(cow, InteractionHand.MAIN_HAND).swing());
            s.at(4.6, () -> alex.crouch(false));
            s.cam().at(0, -22.4, 1.7, -7.2, -19, 0.9, -3, 48).at(6, -20.6, 1.5, -7.4, -19.1, 0.9, -3.2, 42);
        });
    }

    private static Shot charge() {
        return new Shot("charge", 9, NOON, s -> {
            Farm.build(s);
            Farm.extras(s, false, true, true);
            Cow mom = Farm.milky(s.animal(EntityType.COW, -20.5, 0, -13, 270, GrowthStage.ADULT));
            Cow calf = Farm.child(Farm.fed(s.animal(EntityType.COW, -12.5, 0, -12.2, 90, GrowthStage.BABY)), mom);
            rest(mom, PigPose.BEDDED);
            s.puppet(calf);
            Actor steve = s.actor("Steve", false, -10.8, 0, -13, 90);
            steve.lookAt(calf);
            s.at(0.1, () -> AnimalState.setPoseTicks(mom, 1));
            s.at(1.4, () -> steve.hit(calf));
            s.at(2.2, () -> steve.lookAt(mom));
            s.cam().at(0, -14.6, 1.5, -18, -11.8, 0.8, -12.6, 50).at(1.8, -15, 1.4, -18, -12.2, 0.8, -12.6, 50)
                    .at(2.9, -15.6, 1.3, -18.4, -19.6, 0.8, -13, 46).at(5.2, -14.2, 1.4, -18.8, -11, 1, -13, 50)
                    .at(9, -12.4, 1.6, -19, -8.4, 1, -13, 50).follow(mom, -0.4, 0.2, 2.6, 9);
        });
    }

    private static Shot sow() {
        return new Shot("sow", 10, MORNING, s -> {
            Farm.build(s);
            Farm.extras(s, true, false, true);
            Pig sow = Farm.milky(s.animal(EntityType.PIG, -1.5, 0, 11, 90, GrowthStage.ADULT));
            AnimalState.setDependents(sow, 4);
            for (int i = 0; i < 4; i++) {
                Pig piglet = Farm.child(s.animal(EntityType.PIG, 1.2 + (i % 2) * 0.8, 0, 9.2 + i * 0.7, 120, GrowthStage.BABY), sow);
                AnimalState.setNutrition(piglet, 40);
                rest(piglet, PigPose.SITTING);
                s.at(1.4 + i * 0.35, () -> AnimalState.setPoseTicks(piglet, 1));
            }
            s.puppet(sow);
            s.at(0.8, () -> AnimalState.setLieRequest(sow, 200));
            s.cam().at(0, 0.4, 1.5, 7.3, -0.5, 0.3, 10.8, 52).at(10, -2, 1.3, 7.3, -0.9, 0.2, 10.8, 42);
        });
    }

    private static Shot hen() {
        return new Shot("hen", 8, MORNING, s -> {
            Farm.build(s);
            Farm.extras(s, true, true, false);
            Chicken hen = Farm.fed(s.animal(EntityType.CHICKEN, 10, 0, 11.5, 160, GrowthStage.ADULT));
            AnimalState.setBroodTicks(hen, 4000);
            Puppet h = s.puppet(hen);
            s.at(1.8, () -> AnimalState.setBroodTicks(hen, 10));
            s.at(4.6, () -> h.walkTo(8.6, 11.4, 0.7));
            s.at(5.6, () -> h.face(-70));
            s.cam().at(0, 11.2, 0.9, 9.1, 10, 0.25, 11.5, 44).at(8, 9.6, 0.8, 8.6, 9.5, 0.2, 11.5, 40);
        });
    }

    /** A walk past one family of each kind. */
    private static Shot species() {
        return new Shot("species", 10, MORNING, s -> {
            Farm.build(s);
            Farm.extras(s, true, true, true);
            List<EntityType<? extends Animal>> kinds = List.of(EntityType.SHEEP, EntityType.GOAT, EntityType.HORSE,
                    EntityType.LLAMA, EntityType.CAMEL, EntityType.WOLF, EntityType.CAT, EntityType.RABBIT, EntityType.FOX,
                    EntityType.PANDA, EntityType.POLAR_BEAR);
            double x = -25;
            for (EntityType<? extends Animal> kind : kinds) {
                double w = Math.max(0.9, kind.getWidth());
                double at = x + w / 2;
                Animal mom = Farm.fed(s.animal(kind, at, 0, -11.5, 180, GrowthStage.ADULT));
                Animal kid = Farm.child(Farm.fed(s.animal(kind, at + w * 0.4, 0, -13.4, 180, GrowthStage.BABY)), mom);
                s.puppet(mom).lookAt(at - 1, 1, -18);
                s.puppet(kid).lookAt(at - 1, 0.6, -18);
                x += w + 0.9;
            }
            double last = x - 1;
            s.cam().at(0, -25.5, 1.5, -17.6, -23.5, 0.9, -12, 50).at(10, last - 1, 1.5, -17.6, last - 2, 0.9, -12, 50);
        });
    }

    // ------------------------------------------------------------------ the pig

    private static void gardener(Stage s, Actor[] out, double x) {
        Actor steve = s.actor("Steve", false, x, 0, -6.6, 180);
        steve.hold(new ItemStack(Items.IRON_HOE));
        steve.lookAt(x + 0.1, -0.5, -9);
        out[0] = steve;
    }

    private static Shot wallow() {
        return new Shot("wallow", 9, AFTERNOON, s -> {
            Farm.build(s);
            Farm.extras(s, true, true, true);
            Puppet pig = hero(s, 1.2, -0.6, 200, 0);
            Actor[] a = new Actor[1];
            gardener(s, a, 2.5);
            for (double t = 0.5; t < 9; t += 1.3) s.at(t, () -> a[0].swing());
            s.at(0.3, () -> pig.pose(PigPose.WALLOWING, 160));
            s.cam().at(0, -3.4, 0.9, 2.8, 1, 0.3, -0.8, 48).at(9, -1.4, 0.7, 3.6, 1.2, 0.3, -0.8, 38);
        });
    }

    /** The farmer up front, busy; the pig crosses behind, freezes when the hoe stops, and goes on in. */
    private static Shot sneak() {
        return new Shot("sneak", 11, AFTERNOON, s -> {
            Farm.build(s);
            Farm.extras(s, true, true, true);
            Puppet pig = hero(s, -2, -2, 270, 1);
            Actor[] a = new Actor[1];
            gardener(s, a, -0.5);
            for (double t : new double[] {0.4, 1.4, 2.4, 6.2, 7.2, 8.2, 9.2, 10.2}) s.at(t, () -> a[0].swing());
            s.at(0.6, () -> pig.walkTo(2.6, -1.8, 1.1));
            s.at(3.2, () -> a[0].lookAt(-6, 1.5, -8));
            s.at(3.3, () -> pig.lookAt(a[0]));
            s.at(5.4, () -> a[0].lookAt(-0.4, -0.5, -9));
            s.at(6.6, () -> pig.path(List.of(p(4.6, -0.6), p(Farm.DOOR_X, 0), p(10, 0.4)), 1.2));
            s.cam().at(0, 0.6, 2.3, -13.2, 1.4, 0.8, -4, 44).at(11, 0.9, 2.2, -12.6, 2.6, 0.8, -3, 40);
        });
    }

    /** Once round the house like it owns the place: the window, the far wall, the books, and then the bed. */
    private static void toBed(Stage s, Puppet pig) {
        s.at(0.1, () -> pig.path(List.of(p(4.6, -0.2), p(Farm.DOOR_X, 0), p(8.4, -0.8), p(9.6, -2.7)), 1.5).lookAt(9.5, 1.7, -7));
        s.at(3.2, () -> pig.path(List.of(p(10.8, -1.2), p(10.4, 1), p(11.4, 2.5)), 1.5).lookAt(12.5, 1.7, 7));
        s.at(5.6, () -> pig.path(List.of(p(12.8, 1.8), p(12.5, -0.6), p(13.4, -2.6)), 1.5).lookAt(14, 1, -6));
        s.at(8.6, () -> pig.path(List.of(p(12.5, -1), p(12.4, 0.5), p(14.5, 0.5), p(15.3, 0.5)), 1.3));
        // up and down the bed, like a dog, before it settles
        s.at(11.6, () -> pig.path(List.of(p(14.4, 0.5), p(15.1, 0.5)), 1.1));
        s.at(13.4, () -> pig.face(90).lookAt(6, 1.2, 0.5));
        s.at(IN_BED, () -> pig.pose(PigPose.SITTING, 600));
    }

    private static final double IN_BED = 14.4;

    private static Shot floor() {
        return new Shot("floor", 10, GOLDEN, s -> {
            Farm.build(s);
            toBed(s, hero(s, 2.6, -0.6, 270, 1));
            s.cam().at(0, 14.7, 0.7, 2.9, 7.6, 0.5, -0.6, 44).at(3.4, 14.7, 1.1, 2.9, 9, 0.3, -1, 54)
                    .at(8.6, 14.9, 2.2, 3.1, 10.2, 0, -0.2, 58);
        });
    }

    private static Shot bed() {
        return new Shot("bed", IN_BED + 3, GOLDEN, s -> {
            Farm.build(s);
            toBed(s, hero(s, 2.6, -0.6, 270, 1));
            s.cam().at(7, 10.4, 1.8, 2.6, 13.4, 0.4, -0.8, 52).at(11, 10.9, 1.9, 2.3, 14, 0.5, 0.3, 46)
                    .at(17, 11.6, 1.7, 1.7, 14.5, 0.7, 0.45, 40);
        });
    }

    /** Over the pig's shoulder: the farmer comes home. */
    private static Shot caught() {
        return new Shot("caught", IN_BED + 8, GOLDEN, s -> {
            Farm.build(s);
            Puppet pig = hero(s, 2.6, -0.6, 270, 1);
            toBed(s, pig);
            Actor steve = s.actor("Steve", false, 0.5, 0, -5.5, -90);
            steve.hold(new ItemStack(Items.IRON_HOE));
            double t = IN_BED;
            s.at(t - 1.4, () -> steve.path(List.of(p(4.4, -2), p(5, 0), p(7.9, 0.1)), 0.8));
            s.at(t + 1.8, () -> steve.lookAt(9.4, 0, -2));
            s.at(t + 2.7, () -> steve.lookAt(10.8, 0, 1.6));
            s.at(t + 3.6, () -> steve.lookAt(pig.animal));
            s.at(t + 5.2, () -> {
                steve.drop(steve.getMainHandItem().copy(), false);
                steve.hold(ItemStack.EMPTY);
            });
            s.cam().at(t, 15.75, 2.1, 1.5, 8, 0.6, -0.2, 52).at(t + 8, 15.7, 1.95, 1.35, 8, 0.8, -0.1, 44);
        });
    }

    /** What the farmer sees. */
    private static Shot stare() {
        return new Shot("stare", IN_BED + 7, GOLDEN, s -> {
            Farm.build(s);
            Puppet pig = hero(s, 2.6, -0.6, 270, 1);
            toBed(s, pig);
            double t = IN_BED;
            s.at(t + 4.6, () -> pig.animal.playAmbientSound());
            s.cam().at(t + 2, 11.4, 1.6, 0.45, 14.5, 0.9, 0.5, 45).at(t + 7, 12.3, 1.5, 0.48, 14.6, 0.95, 0.5, 38);
        });
    }

    private static Shot end() {
        return new Shot("end", 8, SUNSET, s -> {
            Farm.build(s);
            Farm.extras(s, true, true, true);
            Actor steve = s.actor("Steve", false, -12, 0, -12, 180);
            Actor alex = s.actor("Alex", true, -15.4, 0, -12, 180);
            steve.lookAt(-13.6, 1.5, -20);
            alex.lookAt(-13.6, 1.5, -20);
            Puppet pig = hero(s, -13.7, -12.6, 180, 1);
            pig.lookAt(-13.6, 1, -20);
            s.at(0.5, () -> pig.pose(PigPose.SITTING, 400));
            s.at(3.2, () -> steve.lookAt(pig.animal));
            s.puppet(Farm.fed(s.animal(EntityType.COW, -17.6, 0, -11.4, 180, GrowthStage.ADULT))).lookAt(-13.6, 1, -20);
            s.puppet(Farm.fed(s.animal(EntityType.COW, -17, 0, -13.4, 180, GrowthStage.BABY))).lookAt(-13.6, 1, -20);
            s.puppet(Farm.fed(s.animal(EntityType.SHEEP, -9.8, 0, -11.6, 180, GrowthStage.ADULT))).lookAt(-13.6, 1, -20);
            s.puppet(Farm.fed(s.animal(EntityType.CHICKEN, -10.6, 0, -13.2, 180, GrowthStage.ADULT))).lookAt(-13.6, 1, -20);
            s.cam().at(0, -13.6, 1.4, -18, -13.6, 1.1, -12, 45).at(8, -13.6, 5, -24, -13, 2.2, -10, 50);
        });
    }

    /** Kept down from the warm-up until the script lets it up (pose ticks set to 1). */
    private static void rest(Animal a, PigPose pose) {
        AnimalState.setPose(a, pose);
        AnimalState.setPoseStart(a, a.level().getGameTime() - 40);
        AnimalState.setPoseTicks(a, 2000);
        com.babyneeds.ModMessages.syncToTracking(a);
    }
}
