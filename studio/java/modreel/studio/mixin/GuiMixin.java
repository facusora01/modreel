package modreel.studio.mixin;

import modreel.studio.Director;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.world.level.GameType;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Gui.class)
abstract class GuiMixin {
    @Unique
    private GameType film$mode;

    /**
     * The director stays a spectator, so no hand is drawn (with shaders too); only while the HUD is drawn it counts as
     * survival, for the hotbar, hearts and food.
     */
    @Inject(method = "render", at = @At("HEAD"))
    private void film$survival(GuiGraphics graphics, float partial, CallbackInfo ci) {
        if (!Director.hud()) return;
        GameModeAccessor mode = (GameModeAccessor) Minecraft.getInstance().gameMode;
        film$mode = mode.film$mode();
        mode.film$setMode(GameType.SURVIVAL);
    }

    @Inject(method = "render", at = @At("RETURN"))
    private void film$spectator(GuiGraphics graphics, float partial, CallbackInfo ci) {
        if (film$mode == null) return;
        ((GameModeAccessor) Minecraft.getInstance().gameMode).film$setMode(film$mode);
        film$mode = null;
    }

    @Inject(method = "renderCrosshair", at = @At("HEAD"), cancellable = true)
    private void film$noCrosshair(GuiGraphics graphics, CallbackInfo ci) {
        if (Director.hud()) ci.cancel();
    }
}
