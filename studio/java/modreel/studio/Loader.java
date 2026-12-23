package modreel.studio;

import net.fabricmc.fabric.api.event.player.UseEntityCallback;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.Entity;

/** The only call into a mod loader's API. */
final class Loader {
    private Loader() {
    }

    /** A right-click on an entity: Fabric mods hear it from the network handler, so it is called here too. */
    static InteractionResult useEntity(ServerPlayer player, Entity e, InteractionHand hand) {
        InteractionResult r = UseEntityCallback.EVENT.invoker().interact(player, player.serverLevel(), hand, e, null);
        return r == InteractionResult.PASS ? player.interactOn(e, hand) : r;
    }
}
