package modreel.studio.mixin;

import modreel.studio.Clock;
import modreel.studio.Recorder;
import net.minecraft.client.Minecraft;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Minecraft.class)
abstract class MinecraftMixin {
    /** Lockstep: the server runs its tick before the client runs this one. */
    @Inject(method = "tick", at = @At("HEAD"))
    private void film$lockstep(CallbackInfo ci) {
        Clock.clientTick((Minecraft) (Object) this);
    }

    /** The finished frame, after the shader's final pass and before it goes to the screen. */
    @Inject(method = "runTick", at = @At(value = "INVOKE",
            target = "Lcom/mojang/blaze3d/pipeline/RenderTarget;unbindWrite()V"))
    private void film$capture(boolean tick, CallbackInfo ci) {
        Recorder.frame();
    }
}
