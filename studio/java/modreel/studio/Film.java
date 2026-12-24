package modreel.studio;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import com.mojang.blaze3d.platform.GlStateManager;
import com.mojang.logging.LogUtils;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.commands.arguments.EntityAnchorArgument;
import net.minecraft.core.BlockPos;
import net.minecraft.network.chat.Component;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.Difficulty;
import net.minecraft.world.level.GameRules;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.LevelSettings;
import net.minecraft.world.level.WorldDataConfiguration;
import net.minecraft.world.level.levelgen.WorldOptions;
import net.minecraft.world.level.levelgen.presets.WorldPresets;
import net.minecraft.world.phys.Vec3;
import org.lwjgl.glfw.GLFW;
import org.slf4j.Logger;

/**
 * The film studio: creates a fixed world, builds each shot of the mod's Reel, runs it in lockstep film time and
 * records it. Dev only; run it with the runFilm gradle task.
 */
public final class Film {
    public static final Logger LOG = LogUtils.getLogger();
    /** The mod's storyboard. */
    static Reel reel;
    private static Film film;
    /** First air block above the ground at the middle of the set. Script coordinates are relative to this. */
    public static BlockPos ORIGIN;
    /** True when the run films 1080x1920; a Storyboard can read it to choose other camera keys. */
    public static final boolean VERTICAL = Boolean.getBoolean("film.vertical");
    static final int W = VERTICAL ? 1080 : 1920;
    static final int H = VERTICAL ? 1920 : 1080;

    private enum St { BOOT, JOIN, NEXT, LOAD, REHEARSE, REBUILD, SETTLE, WARM, TAKE, DONE }

    private St st = St.BOOT;
    private int wait;
    private final long born = System.nanoTime();
    private Shot shot;
    private Stage stage;
    /** Every shot is run once unfilmed first; the camera as declared, for the second setup. */
    private boolean rehearsed;
    private Runnable resetCam;
    private long rehearsalStart;
    private long warmStart;
    /** Since when the load, or the settling, has been waiting for the client. */
    private long waitStart;
    /** Where the rehearsed camera starts and what it looks at. */
    private Vec3 startEye, startLook;
    private final Deque<Shot> queue = new ArrayDeque<>();
    private Set<Integer> stills;

    public static Vec3 abs(double x, double y, double z) {
        return new Vec3(ORIGIN.getX() + x, ORIGIN.getY() + y, ORIGIN.getZ() + z);
    }

    static ServerPlayer localPlayer(MinecraftServer server) {
        return server.getPlayerList().getPlayers().isEmpty() ? null : server.getPlayerList().getPlayers().get(0);
    }

    /** At the end of every client tick (MinecraftMixin); the first one starts the studio. */
    public static void clientTick(Minecraft mc) {
        try {
            if (film == null) start();
            film.tick(mc);
        } catch (Exception e) {
            LOG.error("film failed", e);
            Clock.stop();
            mc.stop();
        }
    }

    private static void start() throws ReflectiveOperationException {
        film = new Film();
        String name = System.getProperty("film.reel");
        if (name == null) throw new IllegalStateException("no -Dfilm.reel: film.gradle sets it to the storyboard class");
        reel = (Reel) Class.forName(name).getDeclaredConstructor().newInstance();
        ORIGIN = reel.origin();
        Clock.fps = Integer.getInteger("film.fps", 60);
    }

    private void tick(Minecraft mc) throws Exception {
        switch (st) {
            case BOOT -> {
                if (!(mc.screen instanceof TitleScreen) || mc.getOverlay() != null) {
                    if (System.nanoTime() - born < 180_000_000_000L) return;
                    // a warning or an error screen would keep the run waiting for ever, in silence
                    LOG.error("film failed: no title screen after 3 minutes, the game shows {}", mc.screen == null
                            ? "no screen" : mc.screen.getClass().getName() + " \"" + mc.screen.getTitle().getString() + "\"");
                    st = St.DONE;
                    mc.stop();
                    return;
                }
                if (++wait < 40) return;
                LOG.info("GL_RENDERER: {}", GlStateManager._getString(7937));
                // A decorated window is clamped by the desktop; without the frame it is a clean WxH, even taller than it.
                long win = mc.getWindow().getWindow();
                GLFW.glfwSetWindowAttrib(win, GLFW.GLFW_DECORATED, GLFW.GLFW_FALSE);
                GLFW.glfwSetWindowPos(win, 0, 0);
                GLFW.glfwSetWindowSize(win, W, H);
                createWorld(mc);
                st = St.JOIN;
                wait = 0;
            }
            case JOIN -> {
                MinecraftServer server = mc.getSingleplayerServer();
                if (mc.level == null || mc.player == null || server == null || mc.player.tickCount < 20) return;
                mc.options.hideGui = true;
                mc.options.showSubtitles().set(false);
                server.submit(() -> {
                    server.getGameRules().getRule(GameRules.RULE_DOMOBSPAWNING).set(false, server);
                    server.getGameRules().getRule(GameRules.RULE_DAYLIGHT).set(false, server);
                    server.getGameRules().getRule(GameRules.RULE_WEATHER_CYCLE).set(false, server);
                    server.getGameRules().getRule(GameRules.RULE_RANDOMTICKING).set(0, server);
                    localPlayer(server).setGameMode(GameType.SPECTATOR);
                }).join();
                if (Boolean.getBoolean("film.scan")) {
                    server.submit(() -> Scan.run(server.overworld())).join();
                    mc.stop();
                    st = St.DONE;
                    return;
                }
                String only = System.getProperty("film.shots", "");
                for (Shot s : reel.shots()) {
                    if (only.isEmpty() || Arrays.asList(only.split(",")).contains(s.name)) queue.add(s);
                }
                String sec = System.getProperty("film.stills");
                if (sec != null) {
                    stills = Arrays.stream(sec.split(",")).map(x -> (int) Math.round(Double.parseDouble(x) * Clock.fps))
                            .collect(Collectors.toCollection(HashSet::new));
                }
                st = St.NEXT;
            }
            case NEXT -> {
                shot = queue.poll();
                if (shot == null) {
                    st = St.DONE;
                    mc.stop();
                    return;
                }
                LOG.info("shot {}: setup", shot.name);
                mc.options.hideGui = !shot.hud;
                rehearsed = false;
                resetCam = shot.cam.snapshot();
                build(mc);
            }
            case LOAD -> {
                MinecraftServer server = mc.getSingleplayerServer();
                if (!server.submit(stage::loaded).join()) return;
                // A block that changes while the first mesh of its section is being built is never read again (Sodium
                // drops that rebuild): the take's blocks change only once what its camera starts on is drawn
                if (rehearsed) {
                    mc.player.setPos(startEye.x, startEye.y - mc.player.getEyeHeight(), startEye.z);
                    mc.player.setOldPosAndRot();
                    mc.player.setDeltaMovement(Vec3.ZERO);
                    mc.player.lookAt(EntityAnchorArgument.Anchor.EYES, startLook);
                    if (!Drawn.all(mc.levelRenderer, mc.levelRenderer.hasRenderedAllChunks())) {
                        giveUp(mc, "the chunks stayed undrawn for 3 minutes");
                        return;
                    }
                    LOG.info("shot {}: world drawn in {} ms", shot.name, (System.nanoTime() - waitStart) / 1_000_000);
                }
                Shot s = shot;
                server.submit(() -> {
                    try {
                        s.setup.accept(stage);
                        stage.weather();
                        stage.sweep();
                        Vec3 c = s.cam.startPos();
                        localPlayer(server).teleportTo(c.x, c.y - 1.62, c.z);
                    } catch (RuntimeException e) {
                        LOG.error("shot script failed", e);
                        stage.fail("shot script failed: " + e);
                    }
                }).join();
                Director.shot = shot;
                Director.takeStart = -1;
                wait = 0;
                if (stage.failure != null) {
                    failed(mc, rehearsed ? "in the setup of the take" : "in rehearsal, not filmed");
                } else if (rehearsed) {
                    LOG.info("shot {}: rehearsal and rebuild added {} ms", shot.name, (System.nanoTime() - rehearsalStart) / 1_000_000);
                    Drawn.reset();
                    waitStart = System.nanoTime();
                    st = St.SETTLE;
                } else {
                    rehearsalStart = System.nanoTime();
                    server.submit(stage::rehearse).join();
                    st = St.REHEARSE;
                }
            }
            case REHEARSE -> {
                if (Stage.rehearsing()) return;
                if (stage.failure != null) {
                    failed(mc, "in rehearsal, not filmed");
                    return;
                }
                LOG.info("shot {}: rehearsal passed in {} ms", shot.name, (System.nanoTime() - rehearsalStart) / 1_000_000);
                clear(mc);
                st = St.REBUILD;
                wait = 0;
            }
            case REBUILD -> {
                // the client takes a few ticks to forget what it saw
                if (++wait < 10) return;
                rehearsed = true;
                startEye = shot.cam.posAt(0);
                startLook = shot.cam.startLook();
                resetCam.run();
                build(mc);
            }
            case SETTLE -> {
                Vec3 c = shot.cam.startPos();
                boolean there = mc.player.position().distanceToSqr(c.x, c.y - 1.62, c.z) < 4;
                if (there && Drawn.all(mc.levelRenderer, mc.levelRenderer.hasRenderedAllChunks())) wait++;
                else if (wait > 0) wait--;
                if (wait < 20 && mc.player.tickCount % 400 != 399) return;
                // the clock is stopped, so the server answers at once: the take must not start on blocks of the past
                long behind = mc.getSingleplayerServer().submit(stage::changes).join().entrySet().stream()
                        .filter(e -> mc.level.isLoaded(e.getKey()) && e.getValue().getFluidState().isEmpty()
                                && mc.level.getBlockState(e.getKey()) != e.getValue())
                        .count();
                if (behind > 0) {
                    giveUp(mc, "the client still differs from the server at " + behind + " blocks after 3 minutes");
                    return;
                }
                Clock.start();
                wait = 0;
                warmStart = System.nanoTime();
                st = St.WARM;
            }
            case WARM -> {
                follow(mc, 0);
                if (Clock.stuck != null) stage.fail(Clock.stuck);
                if (stage.failure != null) {
                    failed(mc, "before the take");
                    return;
                }
                boolean drawn = Drawn.all(mc.levelRenderer, mc.levelRenderer.hasRenderedAllChunks());
                if (drawn) warmStart = System.nanoTime();
                else if (System.nanoTime() - warmStart > 60_000_000_000L) {
                    stage.fail("the chunks stayed undrawn for 60 s");
                    failed(mc, "before the take");
                    return;
                }
                if (++wait < shot.warmup || !drawn) return;
                Director.takeStart = Clock.frame;
                mc.getToasts().clear();
                LOG.info("shot {}: rolling, frame {} (tick aligned: {})", shot.name, Clock.frame,
                        Clock.frame % (Clock.fps / 20) == 0);
                Recorder.begin(shot, stills, Boolean.getBoolean("film.draft"));
                stage.startTake();
                st = St.TAKE;
            }
            case TAKE -> {
                follow(mc, Director.time());
                if (Clock.stuck != null) stage.fail(Clock.stuck);
                if (stage.failure != null) {
                    double t = Director.time();
                    Recorder.end();
                    failed(mc, String.format(java.util.Locale.ROOT, "in the take at %.1f s, the video stops there", t));
                    return;
                }
                if (!Recorder.finished()) return;
                Recorder.end();
                clear(mc);
                LOG.info("shot {}: done", shot.name);
                st = St.NEXT;
            }
            case DONE -> {
            }
        }
    }

    /** Fails the shot with its reason once the load or the settling has waited three minutes (a new world streams for one). */
    private void giveUp(Minecraft mc, String why) {
        if (System.nanoTime() - waitStart < 180_000_000_000L) return;
        stage.fail(why);
        failed(mc, "before the take");
    }

    private void build(Minecraft mc) {
        MinecraftServer server = mc.getSingleplayerServer();
        Shot s = shot;
        stage = server.submit(() -> new Stage(server.overworld(), s)).join();
        Drawn.reset();
        waitStart = System.nanoTime();
        st = St.LOAD;
    }

    private void failed(Minecraft mc, String when) {
        LOG.error("shot {}: FAILED {}: {}", shot.name, when, stage.failure);
        clear(mc);
        st = St.NEXT;
    }

    /** Ends a shot or its rehearsal: the set goes, and with it whatever the client still shows or plays of it. */
    private void clear(Minecraft mc) {
        Clock.stop();
        Director.takeStart = -1;
        MinecraftServer server = mc.getSingleplayerServer();
        Stage done = stage;
        requireAnswer(server);
        server.submit(done::cleanup).join();
        mc.particleEngine.setLevel(mc.level);
        mc.getSoundManager().stop();
        mc.gui.clear();
        mc.gui.setOverlayMessage(Component.empty(), false);
        mc.gui.getChat().clearMessages(false);
        mc.gui.getBossOverlay().reset();
    }

    /** A server that no longer answers would keep every join, and mc.stop(), waiting for ever: end the run. */
    private static void requireAnswer(MinecraftServer server) {
        try {
            server.submit(() -> { }).get(60, TimeUnit.SECONDS);
        } catch (Exception e) {
            LOG.error("film failed: the server does not answer, the run stops here", e);
            Runtime.getRuntime().halt(1);
        }
    }

    /** The real local player is a spectator that rides along under the camera, so chunks and shader brightness follow. */
    private void follow(Minecraft mc, double t) {
        Vec3 c = shot.cam.posAt(t);
        mc.player.setPos(c.x, c.y - mc.player.getEyeHeight(), c.z);
        mc.player.setOldPosAndRot();
        mc.player.setDeltaMovement(Vec3.ZERO);
    }

    private static void createWorld(Minecraft mc) throws IOException {
        Path dir = mc.gameDirectory.toPath().resolve("saves").resolve("film");
        if (Files.exists(dir)) {
            try (Stream<Path> walk = Files.walk(dir)) {
                for (Path p : walk.sorted(Comparator.reverseOrder()).toList()) Files.delete(p);
            }
        }
        LevelSettings settings = new LevelSettings("film", GameType.CREATIVE, false, Difficulty.NORMAL, true,
                new GameRules(), WorldDataConfiguration.DEFAULT);
        mc.createWorldOpenFlows().createFreshLevel("film", settings, new WorldOptions(reel.seed(), false, false),
                WorldPresets::createNormalWorldDimensions);
    }
}
