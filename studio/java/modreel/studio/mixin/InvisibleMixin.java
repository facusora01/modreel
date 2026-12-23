package modreel.studio.mixin;

import modreel.studio.Clock;
import net.minecraft.client.Minecraft;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

@Mixin(Entity.class)
abstract class InvisibleMixin {
    /**
     * The director is a spectator, and spectators see invisible entities as ghosts: on film they are as invisible as
     * in survival (the seats of Actor.sit, a mob under a potion).
     */
    @Redirect(method = "isInvisibleTo", at = @At(value = "INVOKE", target = "Lnet/minecraft/world/entity/player/Player;isSpectator()Z"))
    private boolean film$asSurvival(Player player) {
        return !(Clock.rolling && player == Minecraft.getInstance().player) && player.isSpectator();
    }
}
