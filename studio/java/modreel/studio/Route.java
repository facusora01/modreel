package modreel.studio;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;

/**
 * Whether a body can walk somewhere, and the way around if it cannot. No game classes:
 * {@code javac Route.java -d out && java -cp out modreel.studio.Route} checks it.
 */
final class Route {
    /** The solid boxes {x1, y1, z1, x2, y2, z2} of one block, in world coordinates. */
    interface World {
        List<double[]> boxes(int x, int y, int z);
    }

    /** rise: how high it gets up in one go (a step, or a jump). drop: how far down it may fall. */
    record Body(double half, double height, double rise, double drop) {
        Body grown(double by) {
            return new Body(half + by, height, rise, drop);
        }
    }

    /** Where a straight walk ended. If it failed, stop is the box in the way, or null: nothing to stand on. */
    record Walk(boolean ok, double x, double y, double z, double[] stop) {
    }

    private record Node(double x, double y, double z, double cost, double left, Node from) {
    }

    private static final double STEP = 0.1, GRID = 0.5, EPS = 1e-4, ROOM = 0.2;
    /** How far from the start a way around is searched. */
    static final int RADIUS = 32;

    private final World world;
    /** After a find with no way: what stops it at the reachable spot nearest to the target. */
    Walk stopped;
    private final Map<List<Integer>, List<double[]>> cache = new HashMap<>();

    Route(World world) {
        this.world = world;
    }

    /** Every box that overlaps this region (edges that only touch do not count). */
    private List<double[]> near(double x1, double y1, double z1, double x2, double y2, double z2) {
        List<double[]> out = new ArrayList<>();
        // one block lower too: a fence reaches into the block above its own
        for (int x = floor(x1); x <= floor(x2); x++) {
            for (int y = floor(y1) - 1; y <= floor(y2); y++) {
                for (int z = floor(z1); z <= floor(z2); z++) {
                    int bx = x, by = y, bz = z;
                    for (double[] b : cache.computeIfAbsent(List.of(x, y, z), k -> world.boxes(bx, by, bz))) {
                        if (b[0] < x2 - EPS && b[3] > x1 + EPS && b[1] < y2 - EPS && b[4] > y1 + EPS && b[2] < z2 - EPS
                                && b[5] > z1 + EPS) out.add(b);
                    }
                }
            }
        }
        return out;
    }

    private static int floor(double v) {
        return (int) Math.floor(v);
    }

    /** What the body is inside of when its feet are here. */
    private List<double[]> hits(Body b, double x, double y, double z) {
        return near(x - b.half, y, z - b.half, x + b.half, y + b.height, z + b.half);
    }

    /** Straight from (x, y, z) towards (tx, tz), stopping once within 'near' of it, as the walker does. */
    Walk walk(Body b, double x, double y, double z, double tx, double tz, double near) {
        double dx = tx - x, dz = tz - z, dist = Math.sqrt(dx * dx + dz * dz);
        double go = Math.max(0, dist - near * 0.9);
        int steps = (int) Math.ceil(go / STEP);
        for (int i = 1; i <= steps; i++) {
            double f = go * i / steps / dist, nx = x + dx * f, nz = z + dz * f;
            double px = x + dx * (go * (i - 1) / steps / dist), pz = z + dz * (go * (i - 1) / steps / dist);
            List<double[]> in = hits(b, nx, y, nz);
            if (!in.isEmpty()) {
                // step or jump up: there must be room there, and above where it takes off
                double up = y;
                double[] stop = null;
                while (!in.isEmpty()) {
                    for (double[] box : in) {
                        if (box[4] > up) {
                            up = box[4];
                            stop = box;
                        }
                    }
                    if (up - y > b.rise + EPS) return new Walk(false, px, y, pz, stop);
                    in = hits(b, nx, up, nz);
                }
                List<double[]> above = hits(b, px, up, pz);
                if (!above.isEmpty()) return new Walk(false, px, y, pz, above.get(0));
                y = up;
            } else {
                double floor = Double.NEGATIVE_INFINITY;
                for (double[] box : near(nx - b.half, y - b.drop - 0.01, nz - b.half, nx + b.half, y, nz + b.half)) {
                    if (box[4] <= y + EPS) floor = Math.max(floor, box[4]);
                }
                if (floor < y - b.drop - EPS) return new Walk(false, px, y, pz, null);
                y = floor;
            }
        }
        return new Walk(true, x + (steps == 0 ? 0 : dx * go / dist), y, z + (steps == 0 ? 0 : dz * go / dist), null);
    }

    /**
     * A way around, as the points {x, y, z} to go through before the target (empty if it is in sight), or null if
     * there is none within RADIUS blocks. A* on a half-block grid that prefers to keep clear of walls.
     */
    List<double[]> find(Body b, double x, double y, double z, double tx, double tz, double near) {
        PriorityQueue<Node> open = new PriorityQueue<>((p, q) -> Double.compare(p.cost + p.left, q.cost + q.left));
        Map<List<Long>, Double> best = new HashMap<>();
        open.add(new Node(x, y, z, 0, Math.hypot(tx - x, tz - z), null));
        Node closest = open.peek();
        for (int seen = 0; !open.isEmpty() && seen < 40_000; seen++) {
            Node n = open.poll();
            if (n.left < closest.left) closest = n;
            if (n.left <= 1.5 && walk(b, n.x, n.y, n.z, tx, tz, near).ok) return simplify(b, n, tx, tz, near);
            long gx = Math.round(n.x / GRID), gz = Math.round(n.z / GRID);
            for (int i = -1; i <= 1; i++) {
                for (int k = -1; k <= 1; k++) {
                    double nx = (gx + i) * GRID, nz = (gz + k) * GRID;
                    if (i == 0 && k == 0 && n.from != null) continue;
                    if (Math.abs(nx - x) > RADIUS || Math.abs(nz - z) > RADIUS) continue;
                    Walk w = walk(b, n.x, n.y, n.z, nx, nz, 0);
                    if (!w.ok) continue;
                    double cost = n.cost + Math.hypot(nx - n.x, nz - n.z) + (roomy(b, nx, w.y, nz) ? 0 : GRID);
                    List<Long> key = List.of(gx + i, gz + k, Math.round(w.y * 16));
                    Double had = best.get(key);
                    if (had != null && had <= cost) continue;
                    best.put(key, cost);
                    open.add(new Node(nx, w.y, nz, cost, Math.hypot(tx - nx, tz - nz), n));
                }
            }
        }
        stopped = walk(b, closest.x, closest.y, closest.z, tx, tz, near);
        return null;
    }

    private boolean roomy(Body b, double x, double y, double z) {
        // what it can step onto is no wall
        double half = b.half + ROOM;
        return near(x - half, y + 0.6, z - half, x + half, y + b.height, z + half).isEmpty();
    }

    /** Skip every point that can be passed by walking straight, keeping clear of walls wherever there is room. */
    private List<double[]> simplify(Body b, Node last, double tx, double tz, double near) {
        List<Node> nodes = new ArrayList<>();
        for (Node n = last; n != null; n = n.from) nodes.add(n);
        Collections.reverse(nodes);
        nodes.add(new Node(tx, Double.NaN, tz, 0, 0, null));
        List<double[]> out = new ArrayList<>();
        Body fat = b.grown(ROOM);
        int i = 0;
        double y = nodes.get(0).y;
        while (true) {
            Node a = nodes.get(i);
            int to = i + 1;
            double endY = nodes.get(to).y;
            boolean tight = !roomy(b, a.x, a.y, a.z);
            for (int j = i + 2; j < nodes.size(); j++) {
                Node c = nodes.get(j);
                boolean end = j == nodes.size() - 1;
                if (!end) tight &= !roomy(b, nodes.get(j - 1).x, nodes.get(j - 1).y, nodes.get(j - 1).z);
                Walk w = walk(tight ? b : fat, a.x, y, a.z, c.x, c.z, end ? near : 0);
                if (!w.ok || !end && Math.abs(w.y - c.y) > 0.01) break;
                to = j;
                endY = w.y;
            }
            if (to == nodes.size() - 1) return out;
            out.add(new double[] {nodes.get(to).x, endY, nodes.get(to).z});
            y = endY;
            i = to;
        }
    }

    // ------------------------------------------------------------------ self-check

    public static void main(String[] args) {
        Map<List<Integer>, List<double[]>> set = new HashMap<>();
        World world = (x, y, z) -> y == -1 ? List.of(box(x, y, z, 1)) : set.getOrDefault(List.of(x, y, z), List.of());
        Body man = new Body(0.3, 1.8, 1.25, 3);

        check(new Route(world).walk(man, 0.5, 0, 0.5, 6.5, 0.5, 0.25).ok, "free straight line");

        // a wall with its end at z = 3
        for (int z = -3; z <= 3; z++) for (int y = 0; y < 3; y++) put(set, 3, y, z, 1);
        Walk w = new Route(world).walk(man, 0.5, 0, 0.5, 6.5, 0.5, 0.25);
        check(!w.ok && (int) w.stop[0] == 3, "wall blocks");
        List<double[]> way = new Route(world).find(man, 0.5, 0, 0.5, 6.5, 0.5, 0.25);
        check(way != null && !way.isEmpty() && way.size() < 8, "way around the wall: " + way);
        double px = 0.5, py = 0, pz = 0.5;
        for (double[] p : way) {
            Walk leg = new Route(world).walk(man, px, py, pz, p[0], p[2], 0);
            check(leg.ok, "leg to " + p[0] + " " + p[2]);
            px = leg.x;
            py = leg.y;
            pz = leg.z;
        }
        check(new Route(world).walk(man, px, py, pz, 6.5, 0.5, 0.25).ok, "last leg");

        // one block is jumped, a fence (1.5) is not
        set.clear();
        for (int z = -40; z <= 40; z++) put(set, 3, 0, z, 1);
        check(new Route(world).walk(man, 0.5, 0, 0.5, 6.5, 0.5, 0.25).ok, "jump one block");
        check(!new Route(world).walk(new Body(0.3, 1.8, 0.6, 3), 0.5, 0, 0.5, 6.5, 0.5, 0.25).ok, "no jump, no way up");
        for (int z = -40; z <= 40; z++) put(set, 3, 0, z, 1.5);
        check(new Route(world).find(man, 0.5, 0, 0.5, 6.5, 0.5, 0.25) == null, "fence with no end");

        // a doorway 2 high in a long wall, flat floor and then with a slab in front of it
        set.clear();
        for (int z = -40; z <= 40; z++) for (int y = 0; y < 3; y++) if (z != 0 || y == 2) put(set, 3, y, z, 1);
        check(new Route(world).walk(man, 0.5, 0, 0.5, 6.5, 0.5, 0.25).ok, "through the doorway");
        way = new Route(world).find(man, 0.5, 0, 2.5, 6.5, -1.5, 0.25);
        check(way != null, "to the doorway and through it");
        put(set, 2, 0, 0, 0.5);
        w = new Route(world).walk(man, 0.5, 0, 0.5, 6.5, 0.5, 0.25);
        check(!w.ok && w.stop[1] == 2, "the lintel stops it: " + (w.stop == null ? null : w.stop[1]));
        Route none = new Route(world);
        check(none.find(man, 0.5, 0, 2.5, 6.5, 0.5, 0.25) == null, "no other way");
        check(none.stopped.stop()[1] == 2, "the lintel is named");

        // a pit deeper than 3
        World hole = (x, y, z) -> y == -1 && x < 3 ? List.of(box(x, y, z, 1)) : List.of();
        w = new Route(hole).walk(man, 0.5, 0, 0.5, 6.5, 0.5, 0.25);
        check(!w.ok && w.stop == null, "nothing to stand on");
        System.out.println("Route: ok");
    }

    private static double[] box(int x, int y, int z, double height) {
        return new double[] {x, y, z, x + 1, y + height, z + 1};
    }

    private static void put(Map<List<Integer>, List<double[]>> set, int x, int y, int z, double height) {
        set.put(List.of(x, y, z), List.of(box(x, y, z, height)));
    }

    private static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError(what);
    }
}
