package modreel.studio;

import java.util.List;

import net.minecraft.core.BlockPos;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.ai.goal.Goal;

/**
 * The mod's storyboard: the `modreel` entrypoint in modreel_studio's fabric.mod.json. The engine knows no mod classes;
 * everything mod specific goes through here or through the shots' own code.
 */
public interface Reel {
    /** First air block above flat ground, at the middle of the set. Shot coordinates are relative to it. */
    BlockPos origin();

    List<Shot> shots();

    default long seed() {
        return 20260101L;
    }

    /** After an animal has joined the level (the mod has had its say when it joined). */
    default void spawned(Mob mob) {
    }

    /** Goals of a puppet that stay when the rest are removed. */
    default boolean keepGoal(Goal goal) {
        return false;
    }

    /** True: the puppet must not move this mob right now (it is lying down, say). */
    default boolean resting(Mob mob) {
        return false;
    }
}
