package modreel.studio.mixin;

import modreel.studio.Actor;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(AbstractClientPlayer.class)
abstract class SkinMixin {
    @Inject(method = "getSkinTextureLocation", at = @At("HEAD"), cancellable = true)
    private void film$skin(CallbackInfoReturnable<ResourceLocation> cir) {
        ResourceLocation skin = Actor.SKINS.get(((Entity) (Object) this).getUUID());
        if (skin != null) cir.setReturnValue(skin);
    }
}
