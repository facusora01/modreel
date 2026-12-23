package modreel.studio;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

import com.mojang.authlib.GameProfile;
import com.mojang.blaze3d.platform.NativeImage;

import net.fabricmc.fabric.api.event.player.UseEntityCallback;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.client.resources.DefaultPlayerSkin;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.network.Connection;
import net.minecraft.network.PacketSendListener;
import net.minecraft.network.chat.Component;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.PacketFlow;
import net.minecraft.network.protocol.game.ClientboundPlayerInfoRemovePacket;
import net.minecraft.network.protocol.game.ClientboundPlayerInfoUpdatePacket;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.ServerGamePacketListenerImpl;
import net.minecraft.util.Mth;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Pose;
import net.minecraft.world.entity.decoration.ArmorStand;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.BedBlock;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BedPart;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;

/**
 * A real player nobody is playing: it ticks with full physics, shows on the client with a default Steve or Alex
 * skin, and does what the script says. All coordinates are relative to Film.ORIGIN. Call these on the server thread.
 */
public final class Actor extends ServerPlayer {
    /** Actors whose client body and head still have to be turned to the yaw they were spawned with. */
    public static final Set<UUID> TURN = ConcurrentHashMap.newKeySet();
    /** Client skin textures of the actors that were given one. */
    public static final Map<UUID, ResourceLocation> SKINS = new ConcurrentHashMap<>();
    final Way way = new Way(new Way.Reach(0.6, 0.25, 0.25));
    private double speed = 0.8;
    private Supplier<Vec3> look;
    private int food = 20;
    /** The pose the script asked for, instead of the one the game would pick. */
    private Pose posture;
    private ArmorStand seat;
    /** Where it was before sitting or lying down. */
    private Vec3 before;

    private Actor(MinecraftServer server, ServerLevel level, GameProfile profile) {
        super(server, level, profile);
        new Mute(server, this);
    }

    /** Skin model is picked by the UUID, so look for one that gives the wanted model. */
    static Actor spawn(ServerLevel level, String name, boolean slim, Vec3 at, float yaw) {
        UUID id;
        int i = 0;
        do {
            id = UUID.nameUUIDFromBytes((name + i++).getBytes());
        } while (DefaultPlayerSkin.getSkinModelName(id).equals("slim") != slim);
        Actor a = new Actor(level.getServer(), level, new GameProfile(id, name));
        a.gameMode.changeGameModeForPlayer(GameType.SURVIVAL);
        a.moveTo(at.x, at.y, at.z, yaw, 0);
        a.setYHeadRot(yaw);
        a.entityData.set(DATA_PLAYER_MODE_CUSTOMISATION, (byte) 0x7f);
        level.getServer().getPlayerList().broadcastAll(
                new ClientboundPlayerInfoUpdatePacket(ClientboundPlayerInfoUpdatePacket.Action.ADD_PLAYER, a));
        TURN.add(id);
        level.addNewPlayer(a);
        return a;
    }

    void remove() {
        SKINS.remove(getUUID());
        TURN.remove(getUUID());
        level().getServer().getPlayerList().broadcastAll(new ClientboundPlayerInfoRemovePacket(List.of(getUUID())));
        serverLevel().removePlayerImmediately(this, RemovalReason.DISCARDED);
    }

    // ------------------------------------------------------------------ script

    /** Walk to (x, z) at this speed (0..1, 1 is a brisk walk). */
    public Actor walkTo(double x, double z, double speed) {
        return path(List.of(new Vec3(x, 0, z)), speed);
    }

    /** Walk through these points in turn without stopping at each. */
    public Actor path(List<Vec3> points, double speed) {
        if (seat != null || posture == Pose.SLEEPING) stand();
        way.set(points.stream().map(p -> new Vec3(Film.ORIGIN.getX() + p.x, Double.NaN, Film.ORIGIN.getZ() + p.z)).toList());
        this.speed = speed;
        return this;
    }

    public boolean walking() {
        return !way.isEmpty();
    }

    /** Smoothly turn the head, then the body, to a point (relative coordinates) while standing. */
    public Actor lookAt(double x, double y, double z) {
        Vec3 p = Film.abs(x, y, z);
        look = () -> p;
        return this;
    }

    public Actor lookAt(Entity e) {
        look = e::getEyePosition;
        return this;
    }

    public Actor hold(ItemStack stack) {
        setItemInHand(InteractionHand.MAIN_HAND, stack);
        return this;
    }

    public Actor swing() {
        swing(InteractionHand.MAIN_HAND, true);
        return this;
    }

    public Actor crouch(boolean on) {
        setShiftKeyDown(on);
        return this;
    }

    public Actor jump() {
        if (onGround()) jumpFromGround();
        return this;
    }

    /** A real player attack: the mod reacts as it would to anyone. */
    public Actor hit(Entity e) {
        lookAt(e);
        snapLook();
        swing();
        attack(e);
        return this;
    }

    /** A real right-click on an entity: feeding, milking and the rest work. */
    public Actor interact(Entity e, InteractionHand hand) {
        lookAt(e);
        snapLook();
        InteractionResult r = UseEntityCallback.EVENT.invoker().interact(this, serverLevel(), hand, e, null);
        if (r == InteractionResult.PASS) r = interactOn(e, hand);
        if (r.consumesAction()) swing(hand, true);
        return this;
    }

    /** A real right-click on a block (doors, buttons, ...), position relative to the origin. */
    public Actor use(int x, int y, int z) {
        BlockPos pos = Film.ORIGIN.offset(x, y, z);
        lookAt(x + 0.5, y + 0.5, z + 0.5);
        snapLook();
        gameMode.useItemOn(this, serverLevel(), getItemInHand(InteractionHand.MAIN_HAND), InteractionHand.MAIN_HAND,
                new BlockHitResult(Vec3.atCenterOf(pos), Direction.UP, pos, false));
        swing();
        return this;
    }

    // ------------------------------------------------------------------ looks

    /** A 64x64 skin PNG from input/skins; the slim flag of the actor still picks the model. */
    public Actor skin(String file) {
        if (!file.matches("[^/\\\\:]+") || file.contains("..")) {
            throw new IllegalArgumentException("skin " + file + ": give only a file name from input/skins");
        }
        // the run dir is <repo>/run-film
        Path path = FabricLoader.getInstance().getGameDir().toAbsolutePath().normalize().resolveSibling("input/skins").resolve(file);
        if (!Files.exists(path)) path = path.resolve("../../../tools/film/skins").normalize().resolve(file); // projects set up before input existed
        NativeImage image;
        try (InputStream in = Files.newInputStream(path)) {
            image = NativeImage.read(in);
        } catch (IOException e) {
            throw new UncheckedIOException("skin " + file + ": cannot read " + path, e);
        }
        if (image.getWidth() != 64 || image.getHeight() != 64) {
            String size = image.getWidth() + "x" + image.getHeight();
            image.close();
            throw new IllegalArgumentException("skin " + file + " is " + size + ", it must be 64x64");
        }
        ResourceLocation id = new ResourceLocation("modreel_studio", "skins/" + getUUID());
        Minecraft mc = Minecraft.getInstance();
        mc.execute(() -> mc.getTextureManager().register(id, new DynamicTexture(image)));
        SKINS.put(getUUID(), id);
        return this;
    }

    /** Put on each piece in the slot it belongs to (armor, elytra, shield, ...). */
    public Actor wear(ItemStack... pieces) {
        for (ItemStack stack : pieces) setItemSlot(getEquipmentSlotForItem(stack), stack.copy());
        return this;
    }

    public Actor offHand(ItemStack stack) {
        setItemInHand(InteractionHand.OFF_HAND, stack);
        return this;
    }

    /** Food level 0..20, for the HUD; 20 unless set. */
    public Actor food(int level) {
        food = level;
        getFoodData().setFoodLevel(level);
        return this;
    }

    // ------------------------------------------------------------------ poses

    /** Sit as when riding, with the seat this high above the floor of the block it stands in (0.5 for a slab). */
    public Actor sit(double height) {
        stand();
        before = position();
        seat = EntityType.ARMOR_STAND.create(level());
        CompoundTag tag = new CompoundTag();
        tag.putBoolean("Marker", true);
        tag.putBoolean("Invisible", true);
        seat.readAdditionalSaveData(tag);
        seat.setNoGravity(true);
        // a rider hangs 0.35 under a marker, and sits about 0.6 above its own feet
        seat.moveTo(getX(), Mth.floor(getY() + 0.01) + height - 0.25, getZ(), getYRot(), 0);
        Stage.current.mine.add(seat.getUUID());
        level().addFreshEntity(seat);
        startRiding(seat, true);
        return this;
    }

    /** Flat on its back on the ground, feet towards where it was looking. */
    public Actor lie() {
        stand();
        before = position();
        posture = Pose.SLEEPING;
        way.set(List.of());
        setXRot(0);
        setNoGravity(true); // lifted so that the body is not half in the ground
        setPos(getX(), getY() + 0.12, getZ());
        return this;
    }

    /** Sleep in the bed with a half at this block, by day too. */
    public Actor sleep(int x, int y, int z) {
        BlockPos pos = Film.ORIGIN.offset(x, y, z);
        BlockState bed = level().getBlockState(pos);
        if (!(bed.getBlock() instanceof BedBlock)) throw new IllegalArgumentException("no bed at " + x + " " + y + " " + z);
        if (bed.getValue(BedBlock.PART) == BedPart.FOOT) pos = pos.relative(bed.getValue(BedBlock.FACING));
        stand();
        before = position();
        posture = Pose.SLEEPING;
        way.set(List.of());
        startSleeping(pos);
        return this;
    }

    public Actor crawl() {
        stand();
        posture = Pose.SWIMMING;
        return this;
    }

    /** Ends any pose, back where it was before sitting or lying down. */
    public Actor stand() {
        posture = null;
        if (isSleeping()) stopSleeping();
        if (seat != null) {
            stopRiding();
            seat.discard();
            seat = null;
        }
        if (before != null) {
            setNoGravity(false);
            setPos(before);
            // it was put inside a chair (a slab, a stair): stand on it
            for (int i = 0; i < 2 && !level().noCollision(this); i++) setPos(getX(), getY() + 0.5, getZ());
            before = null;
        }
        return this;
    }

    @Override
    protected void updatePlayerPose() {
        if (posture == null) super.updatePlayerPose();
        else setPose(posture);
    }

    /** Daylight must not wake a sleeping actor. */
    @Override
    public void stopSleepInBed(boolean wakeImmediately, boolean updateList) {
        if (posture != Pose.SLEEPING) super.stopSleepInBed(wakeImmediately, updateList);
    }

    // ------------------------------------------------------------------ ticking

    @Override
    public void tick() {
        drive();
        super.tick();
        doTick();
        getFoodData().setFoodLevel(food);
        connection.resetPosition();
        serverLevel().getChunkSource().move(this);
    }

    @Override
    public boolean hurt(DamageSource source, float amount) {
        boolean hurt = super.hurt(source, amount);
        if (getHealth() < 8) setHealth(20);
        return hurt;
    }

    private void snapLook() {
        if (look == null) return;
        Vec3 d = look.get().subtract(getEyePosition());
        setYRot((float) (Mth.atan2(d.z, d.x) * 57.29578) - 90);
        setXRot((float) -(Mth.atan2(d.y, Math.sqrt(d.x * d.x + d.z * d.z)) * 57.29578));
        setYHeadRot(getYRot());
    }

    private void drive() {
        setSpeed((float) getAttributeValue(Attributes.MOVEMENT_SPEED));
        if (posture == Pose.SLEEPING) {
            zza = 0;
            jumping = false;
            return;
        }
        float wantPitch = 0;
        way.route(this, getDimensions(posture != null ? posture : isShiftKeyDown() ? Pose.CROUCHING : Pose.STANDING).height,
                maxUpStep(), 1.25);
        if (!way.isEmpty()) {
            Vec3 wp = way.head();
            double dx = wp.x - getX();
            double dz = wp.z - getZ();
            way.arrive(this);
            if (!way.isEmpty()) {
                float want = (float) (Mth.atan2(dz, dx) * 57.29578) - 90;
                turn(want, 14);
                zza = Math.abs(Mth.wrapDegrees(want - getYRot())) < 50 ? (float) speed : 0;
                jumping = horizontalCollision && onGround();
                if (zza > 0) way.watch(this, speed);
            } else {
                zza = 0;
                jumping = false;
            }
        } else {
            zza = 0;
            jumping = false;
            if (look != null) {
                Vec3 d = look.get().subtract(getEyePosition());
                turn((float) (Mth.atan2(d.z, d.x) * 57.29578) - 90, 9);
                wantPitch = (float) -(Mth.atan2(d.y, Math.sqrt(d.x * d.x + d.z * d.z)) * 57.29578);
            }
        }
        setXRot(getXRot() + Mth.clamp(wantPitch - getXRot(), -6, 6));
    }

    private void turn(float want, float maxStep) {
        float yr = getYRot();
        yr += Mth.clamp(Mth.wrapDegrees(want - yr), -maxStep, maxStep);
        setYRot(yr);
        setYHeadRot(yr);
    }

    /** A connection that goes nowhere, so the server can address this player like any other. */
    private static final class Mute extends ServerGamePacketListenerImpl {
        Mute(MinecraftServer server, ServerPlayer player) {
            super(server, new Connection(PacketFlow.SERVERBOUND), player);
        }

        @Override
        public void send(Packet<?> packet) {
        }

        @Override
        public void send(Packet<?> packet, PacketSendListener listener) {
        }

        @Override
        public void disconnect(Component reason) {
        }
    }
}
