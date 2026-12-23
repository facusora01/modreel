package modreel.studio.mixin;

import modreel.studio.Clock;
import modreel.studio.Film;
import modreel.studio.Recorder;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Minecraft.class)
abstract class MinecraftMixin {
    /** Lockstep: the server runs its tick before the client runs this one. */
    @Inject(method = "tick", at = @At("HEAD"))
    private void film$lockstep(CallbackInfo ci) {
        Clock.clientTick((Minecraft) (Object) this);
    }

    /** The studio's own step, after the game's. */
    @Inject(method = "tick", at = @At("TAIL"))
    private void film$tick(CallbackInfo ci) {
        Film.clientTick((Minecraft) (Object) this);
    }

    /** A screen must never pause the game: the film clock needs the server. */
    @Redirect(method = "runTick", at = @At(value = "INVOKE",
            target = "Lnet/minecraft/client/gui/screens/Screen;isPauseScreen()Z"))
    private boolean film$noPause(Screen screen) {
        return false;
    }

    /** The finished frame, after the shader's final pass and before it goes to the screen. */
    @Inject(method = "runTick", at = @At(value = "INVOKE",
            target = "Lcom/mojang/blaze3d/pipeline/RenderTarget;unbindWrite()V"))
    private void film$capture(boolean tick, CallbackInfo ci) {
        Recorder.frame();
    }
}
