package modreel.studio.mixin;

import net.minecraft.client.model.HumanoidModel;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** The poses of the icon that the game has no animation for. */
@Mixin(HumanoidModel.class)
abstract class FightMixin {
    @Inject(method = "setupAnim(Lnet/minecraft/world/entity/LivingEntity;FFFFF)V", at = @At("TAIL"))
    private void film$pose(LivingEntity e, float a, float b, float c, float d, float f, CallbackInfo ci) {
        if (!(e instanceof Player p)) return;
        HumanoidModel<?> m = (HumanoidModel<?>) (Object) this;
        switch (p.getGameProfile().getName()) {
            case "Knight" -> { // in the air, the sword above the head
                m.rightArm.xRot = -2.5f; m.rightArm.yRot = 0; m.rightArm.zRot = 0.1f;
                m.leftArm.xRot = -0.9f; m.leftArm.yRot = 0; m.leftArm.zRot = -0.5f;
                m.rightLeg.xRot = 0.7f; m.leftLeg.xRot = -1.0f;
            }
            case "Guard" -> { // braced, the shield up
                m.leftArm.xRot = -1.95f; m.leftArm.yRot = 0.45f; m.leftArm.zRot = 0;
                m.rightArm.xRot = 1.2f; m.rightArm.yRot = 0; m.rightArm.zRot = 0.25f;
                m.rightLeg.xRot = 0.5f; m.leftLeg.xRot = -0.4f;
            }
            case "Operator" -> { // both hands on the camera
                m.rightArm.xRot = -1.35f; m.rightArm.yRot = -0.15f; m.rightArm.zRot = 0;
                m.leftArm.xRot = -1.35f; m.leftArm.yRot = 0.15f; m.leftArm.zRot = 0;
            }
            case "Director" -> { // points at the scene
                m.rightArm.xRot = -1.6f; m.rightArm.yRot = 0; m.rightArm.zRot = 0;
            }
            default -> { }
        }
    }
}
