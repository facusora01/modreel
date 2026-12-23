package modreel.studio.mixin;

import modreel.studio.Actor;
import modreel.studio.Stage;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

@Mixin({Player.class, ServerPlayer.class})
abstract class ServerPlayerMixin {
    /** The director rides under the camera, too far from the chest it has open: keep the menu. */
    @Redirect(method = "tick", at = @At(value = "INVOKE",
            target = "Lnet/minecraft/world/inventory/AbstractContainerMenu;stillValid(Lnet/minecraft/world/entity/player/Player;)Z"))
    private boolean film$keepMenu(AbstractContainerMenu menu, Player player) {
        return Stage.current != null && !(player instanceof Actor) || menu.stillValid(player);
    }
}
