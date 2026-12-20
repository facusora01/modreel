package modreel.studio;

import net.minecraft.world.phys.Vec3;

/** Where the camera is for one frame. */
public record Pose(Vec3 pos, float yaw, float pitch, float fov) {
}
