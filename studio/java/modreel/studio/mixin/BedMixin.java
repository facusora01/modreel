package modreel.studio.mixin;

import net.minecraft.client.player.RemotePlayer;
import net.minecraft.core.Direction;
import net.minecraft.world.entity.LivingEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(LivingEntity.class)
abstract class BedMixin {
    /** Forge and NeoForge answer UP, not null, for lying down without a bed, and the renderer then ignores the body yaw. */
    @Inject(method = "getBedOrientation", at = @At("RETURN"), cancellable = true)
    private void film$noBed(CallbackInfoReturnable<Direction> cir) {
        if (cir.getReturnValue() == Direction.UP && (Object) this instanceof RemotePlayer) cir.setReturnValue(null);
    }
}
