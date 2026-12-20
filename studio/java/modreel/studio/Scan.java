package modreel.studio;

import java.util.ArrayList;
import java.util.List;

import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.biome.Climate;
import net.minecraft.world.level.chunk.ChunkGenerator;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.level.levelgen.RandomState;

/** One-off (-Dfilm.scan=true): lists flat plains with forest nearby, to pick Film.ORIGIN. Costs no chunk loading. */
final class Scan {
    private Scan() {
    }

    private record Site(int x, int z, int y, int range, int forest, String biome) {
    }

    static void run(ServerLevel level) {
        ChunkGenerator g = level.getChunkSource().getGenerator();
        RandomState rs = level.getChunkSource().randomState();
        Climate.Sampler cs = rs.sampler();
        List<Site> sites = new ArrayList<>();
        for (int cx = -1000; cx <= 1000; cx += 32) {
            for (int cz = -1000; cz <= 1000; cz += 32) {
                String biome = biome(g, cs, cx, cz);
                if (!biome.matches("plains|sunflower_plains|meadow")) continue;
                int forest = 0;
                for (int r = 40; r <= 120; r += 20) {
                    for (int a = 0; a < 12; a++) {
                        double ang = a * Math.PI / 6;
                        if (biome(g, cs, cx + (int) (Math.cos(ang) * r), cz + (int) (Math.sin(ang) * r)).contains("forest")) forest++;
                    }
                }
                if (forest < 3) continue;
                int min = 999;
                int max = -999;
                for (int dx = -28; dx <= 28; dx += 14) {
                    for (int dz = -28; dz <= 28; dz += 14) {
                        int y = g.getBaseHeight(cx + dx, cz + dz, Heightmap.Types.WORLD_SURFACE_WG, level, rs);
                        min = Math.min(min, y);
                        max = Math.max(max, y);
                    }
                }
                if (min < 65 || max - min > 8) continue;
                sites.add(new Site(cx, cz, g.getBaseHeight(cx, cz, Heightmap.Types.WORLD_SURFACE_WG, level, rs), max - min, forest, biome));
            }
        }
        sites.sort((a, b) -> a.range != b.range ? Integer.compare(a.range, b.range) : Integer.compare(b.forest, a.forest));
        for (Site s : sites.subList(0, Math.min(12, sites.size()))) {
            Film.LOG.info("SITE x={} z={} y={} range={} forest={} {}", s.x, s.z, s.y, s.range, s.forest, s.biome);
        }
        sites.sort((a, b) -> Integer.compare(b.forest, a.forest));
        for (Site s : sites.subList(0, Math.min(12, sites.size()))) {
            Film.LOG.info("FORESTY x={} z={} y={} range={} forest={} {}", s.x, s.z, s.y, s.range, s.forest, s.biome);
        }
    }

    private static String biome(ChunkGenerator g, Climate.Sampler cs, int x, int z) {
        return g.getBiomeSource().getNoiseBiome(x >> 2, 17, z >> 2, cs).unwrapKey().map(k -> k.location().getPath()).orElse("?");
    }
}
