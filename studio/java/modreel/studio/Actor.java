package modreel.studio;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;

import com.mojang.authlib.GameProfile;

import net.fabricmc.fabric.api.event.player.UseEntityCallback;
import net.minecraft.client.resources.DefaultPlayerSkin;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.network.Connection;
import net.minecraft.network.PacketSendListener;
import net.minecraft.network.chat.Component;
import net.minecraft.network.protocol.Packet;
import net.minecraft.network.protocol.PacketFlow;
import net.minecraft.network.protocol.game.ClientboundPlayerInfoRemovePacket;
import net.minecraft.network.protocol.game.ClientboundPlayerInfoUpdatePacket;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.network.ServerGamePacketListenerImpl;
import net.minecraft.util.Mth;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.GameType;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;

/**
 * A real player nobody is playing: it ticks with full physics, shows on the client with a default Steve or Alex
 * skin, and does what the script says. All coordinates are relative to Film.ORIGIN. Call these on the server thread.
 */
public final class Actor extends ServerPlayer {
    private final Deque<Vec3> path = new ArrayDeque<>();
    private double speed = 0.8;
    private Supplier<Vec3> look;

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
        level.addNewPlayer(a);
        return a;
    }

    void remove() {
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
        path.clear();
        for (Vec3 p : points) path.add(Film.abs(p.x, 0, p.z));
        this.speed = speed;
        return this;
    }

    public boolean walking() {
        return !path.isEmpty();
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

    // ------------------------------------------------------------------ ticking

    @Override
    public void tick() {
        drive();
        super.tick();
        doTick();
        getFoodData().setFoodLevel(20);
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
        float wantPitch = 0;
        if (!path.isEmpty()) {
            Vec3 wp = path.peek();
            double dx = wp.x - getX();
            double dz = wp.z - getZ();
            if (Math.sqrt(dx * dx + dz * dz) < (path.size() > 1 ? 0.6 : 0.25)) path.poll();
            if (!path.isEmpty()) {
                float want = (float) (Mth.atan2(dz, dx) * 57.29578) - 90;
                turn(want, 14);
                zza = Math.abs(Mth.wrapDegrees(want - getYRot())) < 50 ? (float) speed : 0;
                jumping = horizontalCollision && onGround();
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
