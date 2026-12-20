package modreel.studio;

import java.util.function.Consumer;

/** One take: a name (the mp4 name), a length, a time of day and the script that builds the set. */
public final class Shot {
    public final String name;
    public final double seconds;
    /** Time of day in ticks: 0 sunrise, 1000 golden morning, 6000 noon, 12000 sunset. */
    public final long dayTime;
    public final Consumer<Stage> setup;
    public final Cam cam = new Cam();
    /** Ticks to run in lockstep before the first frame, so animals settle and the shader's history converges. */
    public int warmup = 80;

    public Shot(String name, double seconds, long dayTime, Consumer<Stage> setup) {
        this.name = name;
        this.seconds = seconds;
        this.dayTime = dayTime;
        this.setup = setup;
    }

    public Shot warmup(int ticks) {
        warmup = ticks;
        return this;
    }

    public int frames() {
        return (int) Math.round(seconds * Clock.fps);
    }
}
