package modreel.studio.mixin;

import modreel.studio.Stage;
import net.minecraft.server.level.ServerLevel;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

@Mixin(ServerLevel.class)
abstract class ServerLevelMixin {
    /** No lightning by chance on a set: it burns, and no two takes would be alike. */
    @Redirect(method = "tickChunk", at = @At(value = "INVOKE", target = "Lnet/minecraft/server/level/ServerLevel;isThundering()Z"))
    private boolean film$noStrikes(ServerLevel level) {
        return Stage.current == null && level.isThundering();
    }
}
