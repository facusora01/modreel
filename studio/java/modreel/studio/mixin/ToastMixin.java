package modreel.studio.mixin;

import modreel.studio.Clock;
import net.minecraft.client.gui.components.toasts.AdvancementToast;
import net.minecraft.client.gui.components.toasts.RecipeToast;
import net.minecraft.client.gui.components.toasts.Toast;
import net.minecraft.client.gui.components.toasts.ToastComponent;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ToastComponent.class)
abstract class ToastMixin {
    /** Items given to the director during a hud shot would pop up recipes and advancements. */
    @Inject(method = "addToast", at = @At("HEAD"), cancellable = true)
    private void film$quiet(Toast toast, CallbackInfo ci) {
        if (Clock.rolling && (toast instanceof AdvancementToast || toast instanceof RecipeToast)) ci.cancel();
    }
}
