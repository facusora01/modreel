package modreel.studio.mixin;

import modreel.studio.Clock;
import com.mojang.blaze3d.systems.RenderSystem;
import net.minecraft.Util;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(Util.class)
abstract class UtilMixin {
    /** The client's clock is film time while rolling; the server thread keeps the real one. */
    @Inject(method = "getNanos", at = @At("HEAD"), cancellable = true)
    private static void film$nanos(CallbackInfoReturnable<Long> cir) {
        if (Clock.rolling && RenderSystem.isOnRenderThread()) cir.setReturnValue(Clock.nanos());
    }
}
