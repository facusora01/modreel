package modreel.studio.mixin;

import modreel.studio.Clock;
import net.minecraft.client.Timer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(Timer.class)
abstract class TimerMixin {
    @org.spongepowered.asm.mixin.Shadow
    public float partialTick;
    @org.spongepowered.asm.mixin.Shadow
    public float tickDelta;

    /** While rolling, every frame is exactly 20/fps ticks long, whatever the wall clock says. */
    @Inject(method = "advanceTime", at = @At("HEAD"), cancellable = true)
    private void film$advance(long millis, CallbackInfoReturnable<Integer> cir) {
        if (!Clock.rolling) return;
        int ticks = Clock.advance();
        partialTick = Clock.partial;
        tickDelta = 20f / Clock.fps;
        cir.setReturnValue(ticks);
    }
}
