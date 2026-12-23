package modreel.studio.mixin;

import com.mojang.blaze3d.platform.Window;
import modreel.studio.Clock;
import modreel.studio.Director;
import net.minecraft.client.Minecraft;
import net.minecraft.client.MouseHandler;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(MouseHandler.class)
abstract class MouseHandlerMixin {
    /** The user's mouse cannot spoil a take. */
    @Inject(method = {"onMove", "onPress", "onScroll"}, at = @At("HEAD"), cancellable = true)
    private void film$ignore(CallbackInfo ci) {
        if (Clock.rolling) ci.cancel();
    }

    /** Screens see the cursor where the script put it. */
    @Inject(method = "xpos", at = @At("HEAD"), cancellable = true)
    private void film$x(CallbackInfoReturnable<Double> cir) {
        Window w = Minecraft.getInstance().getWindow();
        if (Clock.rolling) cir.setReturnValue(Director.mouseX * w.getScreenWidth() / w.getGuiScaledWidth());
    }

    @Inject(method = "ypos", at = @At("HEAD"), cancellable = true)
    private void film$y(CallbackInfoReturnable<Double> cir) {
        Window w = Minecraft.getInstance().getWindow();
        if (Clock.rolling) cir.setReturnValue(Director.mouseY * w.getScreenHeight() / w.getGuiScaledHeight());
    }
}
