package modreel.studio;

import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.LockSupport;

import net.minecraft.client.Minecraft;
import net.minecraft.network.protocol.game.ClientboundPingPacket;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;

/**
 * Film time. While rolling, every rendered frame is exactly 1/fps of film time and the integrated server
 * runs exactly one tick per client tick: the client hands the server one permit, the server runs the tick and
 * answers with a marker packet, and the client drains its packets up to that marker before it ticks.
 */
public final class Clock {
    /** The marker is a vanilla ping with an id from here to here + 0xFFFFFF; PingMixin takes it. */
    public static final int MARKER = 0x6D000000;

    public static volatile boolean rolling;
    public static int fps = 60;
    /** Index of the frame being rendered, -1 before the first. */
    public static volatile int frame = -1;
    /** Fraction of a tick into the current frame. */
    public static float partial;

    private static long base;
    private static final Semaphore PERMITS = new Semaphore(0);
    private static int issued;
    private static int sent;
    private static volatile int done;
    private static boolean acquired;
    /** Why the lockstep gave up, or null: the shot fails with it. */
    static volatile String stuck;

    private Clock() {
    }

    public static void start() {
        if (fps < 40 || fps % 20 != 0) throw new IllegalStateException("fps must be a multiple of 20, at least 40");
        base = System.nanoTime();
        frame = -1;
        partial = 0;
        PERMITS.drainPermits();
        issued = 0;
        sent = 0;
        done = 0;
        stuck = null;
        rolling = true;
    }

    public static void stop() {
        rolling = false;
    }

    /** Film nanoseconds: continuous with the real clock at start, then one frame at a time. */
    public static long nanos() {
        return base + (long) frame * 1_000_000_000L / fps;
    }

    /** Next frame; how many client ticks it needs. */
    public static int advance() {
        frame++;
        long cur = (long) frame * 20 / fps;
        long prev = frame == 0 ? 0 : (long) (frame - 1) * 20 / fps;
        partial = ((long) frame * 20 % fps) / (float) fps;
        return (int) (cur - prev);
    }

    // ------------------------------------------------------------------ client side

    public static void clientTick(Minecraft mc) {
        if (!rolling || mc.getSingleplayerServer() == null) return;
        issued++;
        PERMITS.release();
        long end = System.nanoTime() + 30_000_000_000L;
        while (done < issued && rolling) {
            while (mc.pollTask()) {
                // run the packets that arrived
            }
            if (System.nanoTime() > end) {
                stuck = "lockstep timeout, the server did not finish its tick in 30 s";
                Film.LOG.error(stuck);
                rolling = false;
                return;
            }
            LockSupport.parkNanos(100_000);
        }
    }

    public static void onMarker(int n) {
        done = n;
    }

    // ------------------------------------------------------------------ server side

    public static void serverHead(MinecraftServer server) {
        acquired = false;
        if (!rolling) {
            if (Stage.rehearsing()) Stage.serverTick(server);
            return;
        }
        try {
            while (rolling && !(acquired = PERMITS.tryAcquire(50, TimeUnit.MILLISECONDS))) {
                // wait for the client
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        if (acquired) Stage.serverTick(server);
    }

    public static void serverTail(MinecraftServer server) {
        if (!acquired) return;
        acquired = false;
        ServerPlayer player = Film.localPlayer(server);
        if (player == null) return;
        player.connection.send(new ClientboundPingPacket(MARKER + ++sent));
    }
}
