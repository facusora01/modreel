package modreel.studio.mixin;

import modreel.studio.Clock;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientPacketListener;
import net.minecraft.network.protocol.game.ClientboundPingPacket;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ClientPacketListener.class)
abstract class PingMixin {
    /**
     * The lockstep marker: handled on the main thread only, so after every packet the server sent before it. No pong.
     * On the network thread vanilla hands the packet over to the main one.
     */
    @Inject(method = "handlePing", at = @At("HEAD"), cancellable = true)
    private void film$marker(ClientboundPingPacket packet, CallbackInfo ci) {
        int n = packet.getId() - Clock.MARKER;
        if (n < 0 || n > 0xFFFFFF || !Minecraft.getInstance().isSameThread()) return;
        Clock.onMarker(n);
        ci.cancel();
    }
}
