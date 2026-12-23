package modreel.studio;

import java.util.List;

import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.ai.goal.Goal;

/**
 * The mod's storyboard, named to the engine by -Dfilm.reel (film.gradle). The engine knows no mod classes;
 * everything mod specific goes through here or through the shots' own code.
 */
public interface Reel {
    /** First air block above flat ground, at the middle of the set. Shot coordinates are relative to it. */
    BlockPos origin();

    List<Shot> shots();

    default long seed() {
        return 20260101L;
    }

    /** After each filmed frame, on the client thread: what is wrong with it, which fails the shot, or null. */
    default String frame(Stage stage, int frame) {
        return null;
    }

    /** The set of a shot (or of its rehearsal) is gone and its blocks are back. */
    default void cleared(ServerLevel level) {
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
