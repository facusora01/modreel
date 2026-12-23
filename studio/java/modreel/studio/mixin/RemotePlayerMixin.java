package modreel.studio.mixin;

import modreel.studio.Actor;
import net.minecraft.client.player.RemotePlayer;
import net.minecraft.world.entity.Pose;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(RemotePlayer.class)
abstract class RemotePlayerMixin {
    /** A spawn packet turns neither body nor head: without this a standing actor does not face its yaw. */
    @Inject(method = "tick", at = @At("HEAD"))
    private void film$turn(CallbackInfo ci) {
        RemotePlayer p = (RemotePlayer) (Object) this;
        if (!Actor.TURN.remove(p.getUUID())) return;
        p.yHeadRot = p.yHeadRotO = p.yBodyRot = p.yBodyRotO = p.getYRot();
    }

    /**
     * Lying down, the head stays in line with the body. Without a bed the renderer reads the body yaw as a bed
     * direction, a quarter turn off: correct it so that the feet point where the actor was looking.
     */
    @Inject(method = "tick", at = @At("TAIL"))
    private void film$lying(CallbackInfo ci) {
        RemotePlayer p = (RemotePlayer) (Object) this;
        if (p.getPose() != Pose.SLEEPING) return;
        if (!p.isSleeping()) p.yBodyRot = p.yBodyRotO = -90 - p.getYRot();
        p.yHeadRot = p.yHeadRotO = p.yBodyRot;
    }
}
