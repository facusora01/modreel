package modreel.studio;

/** Where the camera is right now, worked out once per frame. */
public final class Director {
    static Shot shot;
    /** Frame at which the take began, or -1 while warming up. */
    static int takeStart = -1;

    private static int cachedFrame = Integer.MIN_VALUE;
    private static Pose cached;
    /** Cursor for screens during a take, in gui-scaled pixels. */
    public static volatile double mouseX;
    public static volatile double mouseY;

    private Director() {
    }

    public static boolean names() {
        return Clock.rolling && shot != null && shot.names;
    }

    public static boolean hud() {
        return Clock.rolling && shot != null && shot.hud;
    }

    /** Index of the frame inside the take: negative before the first picture. */
    static int takeFrame() {
        return takeStart < 0 ? -1_000_000 : Clock.frame - takeStart - Clock.fps / 20;
    }

    static double time() {
        return Math.max(0, takeFrame()) / (double) Clock.fps;
    }

    public static Pose pose() {
        if (!Clock.rolling || shot == null) return null;
        if (cachedFrame != Clock.frame) {
            cachedFrame = Clock.frame;
            cached = shot.cam.eval(time(), Clock.frame, Clock.partial);
        }
        return cached;
    }
}
