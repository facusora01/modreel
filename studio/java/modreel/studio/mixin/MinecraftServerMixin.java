package modreel.studio.mixin;

import java.util.function.BooleanSupplier;

import modreel.studio.Clock;
import modreel.studio.Stage;
import net.minecraft.Util;
import net.minecraft.server.MinecraftServer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(MinecraftServer.class)
abstract class MinecraftServerMixin {
    @Shadow
    private long nextTickTime;

    /** Lockstep: one tick per permit from the client. */
    @Inject(method = "tickServer", at = @At("HEAD"))
    private void film$wait(BooleanSupplier hasTimeLeft, CallbackInfo ci) {
        Clock.serverHead((MinecraftServer) (Object) this);
    }

    @Inject(method = "tickServer", at = @At("RETURN"))
    private void film$done(BooleanSupplier hasTimeLeft, CallbackInfo ci) {
        Clock.serverTail((MinecraftServer) (Object) this);
        // a rehearsal does not wait for the next 50 ms: the next tick is already due
        if (Stage.rehearsing()) nextTickTime = Util.getMillis() - 50;
    }
}
