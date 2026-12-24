package modreel.studio;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.Collection;
import java.util.Map;

/**
 * Is every changed chunk on the screen? The game answers yes as soon as its job queue is empty, and so do Sodium and
 * Embeddium, while a section can still be listed for a rebuild, sit on a worker or wait for its upload: a take that
 * starts then films the old world. All of it has to stay empty for a while, since the update that lists a changed
 * section takes some frames. Only what will be built is asked: a changed section out of sight may wait for ever.
 * No "graph is dirty" flag is asked either: with shaders it can stay set with nothing left to build.
 * Sodium is read by name (0.5 and Embeddium under me.jellysquid, 0.6 and later under net.caffeinemc).
 */
final class Drawn {
    private static final int QUIET = 20;
    private static int quiet;

    private Drawn() {
    }

    /** A new set is being built: what was quiet before says nothing about it. */
    static void reset() {
        quiet = 0;
    }

    /** vanilla: what the level renderer itself answers. */
    static boolean all(Object levelRenderer, boolean vanilla) {
        quiet = vanilla && idle(levelRenderer) ? quiet + 1 : 0;
        return quiet >= QUIET;
    }

    private static boolean idle(Object levelRenderer) {
        Class<?> sodium = find("net.caffeinemc.mods.sodium.client.render.SodiumWorldRenderer");
        if (sodium == null) sodium = find("me.jellysquid.mods.sodium.client.render.SodiumWorldRenderer");
        if (sodium == null) {
            // Sodium adds its interfaces to the level renderer; only without it is the game's answer the whole one
            if (Arrays.stream(levelRenderer.getClass().getInterfaces()).noneMatch(i -> i.getName().contains(".sodium."))) return true;
            throw broken("class SodiumWorldRenderer", null);
        }
        try {
            Object renderer = sodium.getMethod("instanceNullable").invoke(null);
            Object sections = renderer == null ? null : get(renderer, "renderSectionManager");
            if (sections == null) return true;
            // the sections listed for a rebuild: rebuildLists up to Sodium 0.5, taskLists since 0.6
            return empty(get(sections, has(sections, "taskLists") ? "taskLists" : "rebuildLists"))
                    && empty(get(sections, "buildResults"))
                    // Embeddium only: rebuilds asked for from another thread
                    && (!has(sections, "asyncSubmittedTasks") || empty(get(sections, "asyncSubmittedTasks")))
                    && (int) call(call(sections, "getBuilder"), "getBusyThreadCount") == 0;
        } catch (ReflectiveOperationException e) {
            throw broken(e.getMessage(), e);
        }
    }

    private static IllegalStateException broken(String missing, Exception cause) {
        Film.LOG.error("film failed: this Sodium has no {}, so when its chunks are drawn cannot be told", missing);
        return new IllegalStateException("Sodium has no " + missing, cause);
    }

    /** A queue, or a map of queues. */
    private static boolean empty(Object o) throws ReflectiveOperationException {
        if (o == null) return true;
        if (o instanceof Collection<?> c) return c.isEmpty();
        if (!(o instanceof Map<?, ?> map)) return (boolean) call(o, "isEmpty");
        for (Object v : map.values()) {
            if (!empty(v)) return false;
        }
        return true;
    }

    private static Class<?> find(String name) {
        try {
            return Class.forName(name);
        } catch (ClassNotFoundException e) {
            return null;
        }
    }

    private static boolean has(Object on, String name) {
        return Arrays.stream(on.getClass().getDeclaredFields()).anyMatch(f -> f.getName().equals(name));
    }

    private static Object get(Object on, String name) throws ReflectiveOperationException {
        Field field = on.getClass().getDeclaredField(name);
        field.setAccessible(true);
        return field.get(on);
    }

    private static Object call(Object on, String name) throws ReflectiveOperationException {
        Method method = on.getClass().getMethod(name);
        method.setAccessible(true);
        return method.invoke(on);
    }
}
