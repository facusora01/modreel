package modreel.studio;

import java.util.List;

import com.mojang.blaze3d.platform.NativeImage;

import net.minecraft.Util;
import net.minecraft.client.Camera;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.inventory.ContainerScreen;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.Mth;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.animal.Sheep;
import net.minecraft.world.item.DyeColor;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.block.BedBlock;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.DoorBlock;
import net.minecraft.world.level.block.entity.ChestBlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BedPart;
import net.minecraft.world.level.block.state.properties.DoubleBlockHalf;

/**
 * The engine's own shots, filmed by port.mjs test: they touch every mixin and every risky call. What the engine can
 * see for itself fails the shot; the rest is read on the contact sheets.
 */
public final class Check implements Reel {
    private Actor skinned;
    private Mob ghost;
    private Actor lying;
    private boolean sound;
    private boolean menu;
    private BlockPos door;
    private BlockState wasThere;
    private long nanos;

    @Override
    public BlockPos origin() {
        return new BlockPos(-776, 82, 248);
    }

    @Override
    public List<Shot> shots() {
        return List.of(new Shot("check_walk", 4, 1200, this::walk),
                new Shot("check_hud", 3.5, 6000, this::hud).hud().names(),
                new Shot("check_menu", 3, 6000, this::menu),
                new Shot("check_night", 4, 18000, this::night).thunder());
    }

    private void set(Stage s) {
        skinned = null;
        ghost = null;
        lying = null;
        sound = false;
        menu = false;
        s.flatten(-10, -10, 10, 8);
    }

    /** An actor with a skin of its own goes round a wall and turns, a puppet walks, the camera moves and zooms. */
    private void walk(Stage s) {
        set(s);
        s.fill(0, 0, -1, 0, 2, 3, Blocks.STONE_BRICKS.defaultBlockState());
        skinned = s.actor("Check", false, -4, 0, 1, 270).skin(skin());
        Actor a = skinned;
        s.at(0.2, () -> a.walkTo(3.5, 1, 1));
        s.at(3, () -> a.lookAt(3.5, 1.6, -8));
        Puppet pig = s.puppet(s.mob(EntityType.PIG, -3, 0, -3.5, 270));
        s.at(0.2, () -> pig.walkTo(3, -3.5, 1));
        s.cam().at(0, -2, 6.5, -10, 0, 0.5, 0, 70).at(4, 3, 4.5, -9, 0, 0.8, 0, 45);
    }

    /** Names, the HUD of an actor, an invisible cow, a sheep that gets dyed and a door that is opened. */
    private void hud(Stage s) {
        set(s);
        door = Film.ORIGIN.offset(2, 0, 0);
        wasThere = s.level.getBlockState(door);
        BlockState oak = Blocks.OAK_DOOR.defaultBlockState().setValue(DoorBlock.FACING, Direction.SOUTH);
        s.set(2, 0, 0, oak);
        s.set(2, 1, 0, oak.setValue(DoorBlock.HALF, DoubleBlockHalf.UPPER));
        ghost = s.mob(EntityType.COW, -2.5, 0, 0, 180);
        s.puppet(ghost);
        ghost.addEffect(new MobEffectInstance(MobEffects.INVISIBILITY, 1200, 0, false, false));
        Actor a = s.actor("Check", true, 0.8, 0, 0, 180).hold(new ItemStack(Items.DIAMOND_PICKAXE));
        a.getInventory().setItem(1, new ItemStack(Items.BREAD, 12));
        a.getInventory().setItem(2, new ItemStack(Items.TORCH, 40));
        a.wear(new ItemStack(Items.IRON_CHESTPLATE));
        a.food(13);
        s.hudOf(a);
        s.at(0.3, () -> {
            a.hurt(s.level.damageSources().generic(), 7);
            a.addEffect(new MobEffectInstance(MobEffects.MOVEMENT_SPEED, 1200, 0));
            a.giveExperienceLevels(7);
            a.giveExperiencePoints(12);
        });
        s.at(1.5, () -> a.use(2, 0, 0));
        Sheep sheep = s.mob(EntityType.SHEEP, -1.3, 0, 0.8, 180);
        s.puppet(sheep);
        s.at(2.5, () -> { // the one call into the loader; vanilla, so that no mod has a say in it
            a.hold(new ItemStack(Items.RED_DYE)).interact(sheep, InteractionHand.MAIN_HAND);
            if (sheep.getColor() != DyeColor.RED) s.fail("the sheep was not dyed");
        });
        sound = true;
        s.cam().at(0, 0.5, 1.8, -5, 0, 0.9, 0, 60).at(3.5, 1, 1.7, -4.5, 0.3, 0.9, 0, 55);
    }

    /** A chest far from the camera, its menu and the tooltips of two items. */
    private void menu(Stage s) {
        set(s);
        s.set(0, 0, 0, Blocks.CHEST.defaultBlockState());
        ChestBlockEntity chest = (ChestBlockEntity) s.level.getBlockEntity(Film.ORIGIN);
        chest.setItem(0, new ItemStack(Items.APPLE, 5));
        chest.setItem(4, new ItemStack(Items.DIAMOND_SWORD));
        chest.setItem(13, new ItemStack(Items.GOLD_INGOT, 32));
        s.at(0.3, () -> s.menu(chest));
        // the first and the fifth slot of a chest screen, 176x166 in the middle
        s.at(0.8, () -> slot(s, 0));
        s.at(1.9, () -> slot(s, 4));
        menu = true;
        s.cam().at(0, 0, 5, -13, 0, 0.5, 0, 55).at(3, 1, 5, -13, 0, 0.5, 0, 55);
    }

    private static void slot(Stage s, int column) {
        var w = Minecraft.getInstance().getWindow();
        s.mouse((w.getGuiScaledWidth() - 176) / 2 + 16 + 18 * column, (w.getGuiScaledHeight() - 166) / 2 + 26);
    }

    /** A night of rain and lightning: one sits, one lies, one sleeps, one crawls. */
    private void night(Stage s) {
        set(s);
        for (int x = -6; x <= 6; x += 3) s.set(x, -1, -2, Blocks.SEA_LANTERN.defaultBlockState());
        s.set(-4, 0, 0, Blocks.SMOOTH_STONE_SLAB.defaultBlockState());
        s.actor("Sit", false, -3.5, 0.5, 0.5, 180).sit(0.5);
        lying = s.actor("Lie", true, -1.5, 0, 0.5, 180).lie();
        BlockState bed = Blocks.RED_BED.defaultBlockState().setValue(BedBlock.FACING, Direction.SOUTH);
        s.set(1, 0, 0, bed);
        s.set(1, 0, 1, bed.setValue(BedBlock.PART, BedPart.HEAD));
        s.actor("Sleep", false, 2.5, 0, 0.5, 90).sleep(1, 0, 0);
        Actor crawl = s.actor("Crawl", true, 3.5, 0, -0.5, 90).crawl();
        s.at(0.5, () -> crawl.walkTo(5.5, -0.5, 0.6));
        s.at(1.2, () -> s.lightning(-3, 0, 9));
        s.at(2.8, () -> s.lightning(4, 0, 8));
        s.cam().at(0, -1, 4, -7, 0, 0.3, 0.5, 60).at(4, 1, 3.5, -6.5, 0.3, 0.3, 0.5, 58);
    }

    @Override
    public String frame(Stage stage, int frame) {
        Minecraft mc = Minecraft.getInstance();
        Camera cam = mc.gameRenderer.getMainCamera();
        Pose p = Director.pose();
        if (cam.getPosition().distanceToSqr(p.pos()) > 1e-6 || Math.abs(Mth.wrapDegrees(cam.getYRot() - p.yaw())) > 0.01
                || Math.abs(cam.getXRot() - p.pitch()) > 0.01) return "the camera is not where the director put it";
        long was = nanos;
        nanos = Util.getNanos();
        if (frame > 0 && Math.abs(nanos - was - 1_000_000_000L / Clock.fps) > 1) {
            return "the client clock advanced " + (nanos - was) + " ns in a frame, not 1/fps";
        }
        if (frame != Clock.fps) return lastFrame(stage, frame);
        if (skinned != null) {
            Entity e = mc.level.getEntity(skinned.getId());
            var want = Actor.SKINS.get(skinned.getUUID());
            if (want == null || !(e instanceof AbstractClientPlayer c) || !want.equals(c.getSkinTextureLocation())) {
                return "the client does not use the actor's skin";
            }
        }
        if (ghost != null) {
            Entity e = mc.level.getEntity(ghost.getId());
            if (e == null || !e.isInvisibleTo(mc.player)) return "the invisible cow shows";
        }
        if (lying != null) {
            if (!(mc.level.getEntity(lying.getId()) instanceof LivingEntity e) || !e.hasPose(net.minecraft.world.entity.Pose.SLEEPING)) {
                return "the actor does not lie down";
            }
            // the renderer turns the body by this when it is not null: without a bed the actor's own yaw must count
            if (e.getBedOrientation() != null) return "the actor lying without a bed is turned (see BedMixin)";
        }
        if (menu && !(mc.screen instanceof ContainerScreen)) return "the chest menu is not open";
        return null;
    }

    private String lastFrame(Stage stage, int frame) {
        return sound && frame == stage.shot.frames() - 1 && Recorder.soundCount() == 0 ? "no sound was logged" : null;
    }

    @Override
    public void cleared(ServerLevel level) {
        if (door != null && level.getBlockState(door) != wasThere) {
            Film.LOG.error("the door is still there after the shot: {}", level.getBlockState(door));
        }
        door = null;
    }

    /** 64x64, in loud colours so that it cannot be taken for a default skin: green face, magenta body. */
    private static NativeImage skin() {
        NativeImage img = new NativeImage(64, 64, true);
        img.fillRect(0, 0, 64, 64, 0xFFFF00FF);
        img.fillRect(32, 0, 32, 16, 0); // the hat layer
        img.fillRect(8, 8, 8, 8, 0xFF00FF00);
        img.fillRect(9, 11, 2, 2, 0xFF000000);
        img.fillRect(13, 11, 2, 2, 0xFF000000);
        return img;
    }
}
