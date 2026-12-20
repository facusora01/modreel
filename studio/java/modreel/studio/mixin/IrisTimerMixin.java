package modreel.studio.mixin;

import java.util.OptionalLong;

import modreel.studio.Clock;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Pseudo
@Mixin(targets = "net.irisshaders.iris.uniforms.SystemTimeUniforms$Timer", remap = false)
abstract class IrisTimerMixin {
    @Shadow
    private float frameTimeCounter;
    @Shadow
    private float lastFrameTime;
    @Shadow
    private OptionalLong lastStartTime;

    /**
     * Iris counts whole milliseconds between frames, which is 4% short at 60 fps; use the exact film step. Between
     * takes too: going back from film time to the wall clock can give a negative step, and the shader turns black for good.
     */
    @Inject(method = "beginFrame", at = @At("HEAD"), cancellable = true)
    private void film$step(long start, CallbackInfo ci) {
        lastFrameTime = lastStartTime.isPresent() ? 1f / Clock.fps : 0f;
        frameTimeCounter += lastFrameTime;
        if (frameTimeCounter >= 3600f) frameTimeCounter = 0f;
        lastStartTime = OptionalLong.of(start);
        ci.cancel();
    }
}
