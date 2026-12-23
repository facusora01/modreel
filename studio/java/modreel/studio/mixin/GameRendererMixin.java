package modreel.studio.mixin;

import modreel.studio.Director;
import modreel.studio.Pose;
import net.minecraft.client.Camera;
import net.minecraft.client.renderer.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(GameRenderer.class)
abstract class GameRendererMixin {
    /** A hud shot shows no outline around whatever the spectator happens to face. */
    @Inject(method = "shouldRenderBlockOutline", at = @At("HEAD"), cancellable = true)
    private void film$noOutline(CallbackInfoReturnable<Boolean> cir) {
        if (Director.hud()) cir.setReturnValue(false);
    }

    @Inject(method = "getFov", at = @At("RETURN"), cancellable = true)
    private void film$fov(Camera camera, float partial, boolean useFovSetting, CallbackInfoReturnable<Double> cir) {
        Pose p = Director.pose();
        if (p != null) cir.setReturnValue((double) p.fov());
    }
}
