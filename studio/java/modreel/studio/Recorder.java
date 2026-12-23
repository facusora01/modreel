package modreel.studio;

import java.awt.image.BufferedImage;
import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.Channels;
import java.nio.channels.WritableByteChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;

import javax.imageio.ImageIO;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.mojang.blaze3d.pipeline.RenderTarget;
import com.mojang.blaze3d.platform.GlStateManager;

import net.minecraft.client.Minecraft;
import net.minecraft.client.resources.sounds.SoundInstance;
import net.minecraft.client.resources.sounds.Sound;
import net.minecraft.util.Mth;
import net.minecraft.util.RandomSource;
import net.minecraft.world.phys.Vec3;
import org.lwjgl.opengl.GL11;

/** Reads each finished frame, pipes it to ffmpeg (or saves stills) and keeps the sound log of the take. */
public final class Recorder {
    private static final File OUT = new File(Film.VERTICAL ? "film-vertical" : "film");

    private static boolean active;
    private static boolean finished;
    private static String name;
    private static int total;
    private static int w;
    private static int h;
    private static int ow;
    private static int oh;
    private static Set<Integer> stills;
    private static int lastStill;
    private static Process ffmpeg;
    private static Thread writer;
    private static final BlockingQueue<ByteBuffer> FREE = new ArrayBlockingQueue<>(6);
    private static final BlockingQueue<ByteBuffer> FULL = new ArrayBlockingQueue<>(6);
    private static final ByteBuffer EOF = ByteBuffer.allocate(0);
    private static JsonArray sounds = new JsonArray();
    private static int count;

    private Recorder() {
    }

    static int soundCount() {
        return sounds.size();
    }

    static boolean finished() {
        return finished;
    }

    /** stills: frame numbers to save as PNG instead of a video, or null for the mp4. */
    static void begin(Shot shot, Set<Integer> stillFrames, boolean draft) throws IOException, InterruptedException {
        RenderTarget t = Minecraft.getInstance().getMainRenderTarget();
        w = t.width;
        h = t.height;
        Film.LOG.info("capture buffer {}x{}", w, h);
        ow = draft ? Film.W / 2 : Film.W;
        oh = draft ? Film.H / 2 : Film.H;
        if (Film.VERTICAL && w * oh != h * ow) {
            throw new IOException("captured " + w + "x" + h + ", wanted " + Film.W + "x" + Film.H);
        }
        name = shot.name;
        total = shot.frames();
        stills = stillFrames;
        lastStill = stills == null ? 0 : stills.stream().mapToInt(i -> i).max().orElse(0);
        finished = false;
        count = 0;
        sounds = new JsonArray();
        OUT.mkdirs();
        if (stills == null) {
            FREE.clear();
            FULL.clear();
            for (int i = 0; i < 6; i++) FREE.add(ByteBuffer.allocateDirect(w * h * 3));
            startFfmpeg(shot);
        }
        active = true;
    }

    private static void startFfmpeg(Shot shot) throws IOException, InterruptedException {
        boolean nvenc = new ProcessBuilder("ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=s=256x256:d=0.1",
                "-c:v", "h264_nvenc", "-f", "null", "-").inheritIO().start().waitFor() == 0;
        List<String> cmd = new ArrayList<>(List.of("ffmpeg", "-y", "-v", "warning", "-f", "rawvideo", "-pixel_format", "rgb24",
                "-video_size", w + "x" + h, "-framerate", String.valueOf(Clock.fps), "-i", "-", "-an",
                "-vf", "vflip,scale=" + ow + ":" + oh + ":flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p"));
        if (nvenc) cmd.addAll(List.of("-c:v", "h264_nvenc", "-preset", "p5", "-tune", "hq", "-rc", "vbr", "-cq", "16", "-b:v", "0"));
        else cmd.addAll(List.of("-c:v", "libx264", "-crf", "14", "-preset", "fast"));
        cmd.addAll(List.of("-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
                "-r", String.valueOf(Clock.fps), "-movflags", "+faststart", new File(OUT, name + ".mp4").getPath()));
        Film.LOG.info("encoder: {}", nvenc ? "h264_nvenc" : "libx264");
        ProcessBuilder pb = new ProcessBuilder(cmd);
        pb.redirectError(new File(OUT, name + ".ffmpeg.log"));
        ffmpeg = pb.start();
        WritableByteChannel pipe = Channels.newChannel(ffmpeg.getOutputStream());
        writer = new Thread(() -> {
            try {
                for (ByteBuffer b = FULL.take(); b != EOF; b = FULL.take()) {
                    b.rewind();
                    while (b.hasRemaining()) pipe.write(b);
                    FREE.put(b);
                }
                pipe.close();
            } catch (IOException | InterruptedException e) {
                Film.LOG.error("ffmpeg pipe", e);
            }
        }, "film-writer");
        writer.start();
    }

    /** At the end of every rendered frame, just before it goes to the screen. */
    public static void frame() {
        if (!active) return;
        int k = Director.takeFrame();
        if (k < 0) return;
        boolean wantStill = stills != null && stills.contains(k);
        if (stills == null || wantStill) {
            try {
                capture(k, wantStill);
            } catch (IOException | InterruptedException e) {
                Film.LOG.error("capture", e);
                finished = true;
            }
        }
        Stage stage = Stage.current;
        String wrong = stage == null ? null : Film.reel.frame(stage, k);
        if (wrong != null) stage.fail(wrong);
        count++;
        if (k >= (stills == null ? total - 1 : lastStill)) finished = true;
    }

    private static void capture(int k, boolean still) throws IOException, InterruptedException {
        RenderTarget t = Minecraft.getInstance().getMainRenderTarget();
        ByteBuffer b = still ? ByteBuffer.allocateDirect(w * h * 3) : FREE.take();
        b.clear();
        GlStateManager._glBindFramebuffer(36008, t.frameBufferId);
        GL11.glPixelStorei(GL11.GL_PACK_ALIGNMENT, 1);
        GL11.glReadPixels(0, 0, w, h, GL11.GL_RGB, GL11.GL_UNSIGNED_BYTE, b);
        if (!still) {
            FULL.put(b);
            return;
        }
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                int i = ((h - 1 - y) * w + x) * 3;
                img.setRGB(x, y, (b.get(i) & 255) << 16 | (b.get(i + 1) & 255) << 8 | (b.get(i + 2) & 255));
            }
        }
        ImageIO.write(img, "png", new File(OUT, name + "_" + String.format("%.2f", k / (double) Clock.fps) + ".png"));
    }

    static void end() {
        if (!active) return;
        active = false;
        try {
            if (ffmpeg != null) {
                FULL.put(EOF);
                writer.join();
                ffmpeg.waitFor();
                Film.LOG.info("{}.mp4 done, {} frames, ffmpeg exit {}", name, count, ffmpeg.exitValue());
                ffmpeg = null;
            }
            JsonObject root = new JsonObject();
            root.addProperty("fps", Clock.fps);
            root.addProperty("frames", total);
            root.addProperty("width", ow);
            root.addProperty("height", oh);
            root.add("sounds", sounds);
            Files.writeString(new File(OUT, name + ".sounds.json").toPath(), root.toString(), StandardCharsets.UTF_8);
        } catch (IOException | InterruptedException e) {
            Film.LOG.error("finishing take", e);
        }
    }

    /** Called when the sound engine has picked the file for a sound. */
    public static void sound(SoundInstance inst) {
        if (!active || Director.takeFrame() < 0) return;
        Sound sound = inst.getSound();
        Pose cam = Director.pose();
        if (sound == null || cam == null) return;
        RandomSource rnd = RandomSource.create();
        float volume = inst.getVolume() * sound.getVolume().sample(rnd);
        float pitch = inst.getPitch() * sound.getPitch().sample(rnd);
        double gain = Mth.clamp(volume, 0, 1);
        double pan = 0;
        if (!inst.isRelative()) {
            Vec3 d = new Vec3(inst.getX(), inst.getY(), inst.getZ()).subtract(cam.pos());
            double dist = d.length();
            if (inst.getAttenuation() == SoundInstance.Attenuation.LINEAR) {
                double reach = Math.max(volume, 1) * sound.getAttenuationDistance();
                gain *= Mth.clamp(1 - dist / reach, 0, 1);
            }
            double yaw = Math.toRadians(cam.yaw());
            double hx = d.x;
            double hz = d.z;
            double hl = Math.sqrt(hx * hx + hz * hz);
            if (hl > 1e-4) pan = Mth.clamp((hx * -Math.cos(yaw) + hz * -Math.sin(yaw)) / hl * Math.min(1, hl / 2), -1, 1);
        }
        if (gain < 0.01) return;
        JsonObject o = new JsonObject();
        o.addProperty("t", Math.round(Director.takeFrame() / (double) Clock.fps * 1000) / 1000.0);
        o.addProperty("event", inst.getLocation().toString());
        o.addProperty("file", sound.getLocation().toString());
        o.addProperty("volume", Math.round(volume * 1000) / 1000.0);
        o.addProperty("pitch", Math.round(pitch * 1000) / 1000.0);
        o.addProperty("pan", Math.round(pan * 1000) / 1000.0);
        o.addProperty("gain", Math.round(gain * 1000) / 1000.0);
        sounds.add(o);
    }
}
