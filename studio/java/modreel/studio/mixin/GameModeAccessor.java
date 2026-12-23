package modreel.studio.mixin;

import net.minecraft.client.multiplayer.MultiPlayerGameMode;
import net.minecraft.world.level.GameType;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

@Mixin(MultiPlayerGameMode.class)
public interface GameModeAccessor {
    @Accessor("localPlayerMode")
    GameType film$mode();

    @Accessor("localPlayerMode")
    void film$setMode(GameType mode);
}
