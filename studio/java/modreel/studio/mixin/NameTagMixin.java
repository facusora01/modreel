package modreel.studio.mixin;

import modreel.studio.Clock;
import modreel.studio.Director;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(LivingEntityRenderer.class)
abstract class NameTagMixin {
    @Inject(method = "shouldShowName(Lnet/minecraft/world/entity/LivingEntity;)Z", at = @At("HEAD"), cancellable = true)
    private void film$noTags(LivingEntity entity, CallbackInfoReturnable<Boolean> cir) {
        if (!Clock.rolling) return;
        if (!Director.names()) cir.setReturnValue(false);
        else if (entity != Minecraft.getInstance().player && (entity instanceof Player && !entity.isInvisible()
                || entity.hasCustomName() && entity.isCustomNameVisible())) cir.setReturnValue(true);
        // anything else: vanilla and the mods decide
    }
}
