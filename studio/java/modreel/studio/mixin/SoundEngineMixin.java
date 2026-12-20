package modreel.studio.mixin;

import modreel.studio.Recorder;
import net.minecraft.client.resources.sounds.SoundInstance;
import net.minecraft.client.sounds.SoundEngine;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(SoundEngine.class)
abstract class SoundEngineMixin {
    /** By the time play returns the engine has picked the actual sound file. */
    @Inject(method = "play", at = @At("RETURN"))
    private void film$log(SoundInstance instance, CallbackInfo ci) {
        Recorder.sound(instance);
    }
}
