package com.nurvyymelon.meowalarm;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;

import java.util.HashMap;
import java.util.Map;

/**
 * Pure Android Canvas pixel-art renderer for the MeowAlarm Interactive Home Screen Widget.
 * Renders:
 *  - Exact 24x24 workspace pixel cat sprites across 4 poses (idle, sleep, purr, wave)
 *    and all 10 cat coats (ginger, tuxedo, calico, midnight, sakura, matcha, siamese, cyber, honey, ragdoll).
 *  - Retro Tamagotchi / Pixel-OS window card backgrounds tailored to all 5 app themes.
 */
public final class PixelCatWidgetRenderer {

    private PixelCatWidgetRenderer() {}

    public static final class ThemePalette {
        public final int bgOuter;
        public final int bgInner;
        public final int topBar;
        public final int borderOuter;
        public final int borderLight;
        public final int textPrimary;
        public final int textTime;
        public final int textMuted;
        public final int accent;
        public final int accentText;
        public final int pillBg;
        public final int decor1;
        public final int decor2;

        ThemePalette(int bgOuter, int bgInner, int topBar, int borderOuter, int borderLight,
                     int textPrimary, int textTime, int textMuted, int accent, int accentText,
                     int pillBg, int decor1, int decor2) {
            this.bgOuter = bgOuter;
            this.bgInner = bgInner;
            this.topBar = topBar;
            this.borderOuter = borderOuter;
            this.borderLight = borderLight;
            this.textPrimary = textPrimary;
            this.textTime = textTime;
            this.textMuted = textMuted;
            this.accent = accent;
            this.accentText = accentText;
            this.pillBg = pillBg;
            this.decor1 = decor1;
            this.decor2 = decor2;
        }
    }

    public static ThemePalette getThemePalette(String themeId) {
        if ("midnight".equals(themeId)) {
            return new ThemePalette(
                Color.parseColor("#0D1024"), Color.parseColor("#181D3C"), Color.parseColor("#252C58"),
                Color.parseColor("#4B5596"), Color.parseColor("#6E79C4"),
                Color.parseColor("#F3F5FF"), Color.parseColor("#FDE68A"), Color.parseColor("#A4AED6"),
                Color.parseColor("#8B5CF6"), Color.parseColor("#FFFFFF"), Color.parseColor("#2A3163"),
                Color.parseColor("#FDE047"), Color.parseColor("#93C5FD")
            );
        }
        if ("sakura".equals(themeId)) {
            return new ThemePalette(
                Color.parseColor("#FFE4EF"), Color.parseColor("#FFF6FA"), Color.parseColor("#FFD2E5"),
                Color.parseColor("#D64B7C"), Color.parseColor("#FFFFFF"),
                Color.parseColor("#3A1728"), Color.parseColor("#BE185D"), Color.parseColor("#8A556D"),
                Color.parseColor("#E55284"), Color.parseColor("#FFFFFF"), Color.parseColor("#FCE0EC"),
                Color.parseColor("#F472B6"), Color.parseColor("#FBCFE8")
            );
        }
        if ("matcha".equals(themeId)) {
            return new ThemePalette(
                Color.parseColor("#E4EED9"), Color.parseColor("#F6FAF0"), Color.parseColor("#D5E5C3"),
                Color.parseColor("#4F772D"), Color.parseColor("#FFFFFF"),
                Color.parseColor("#1F2E19"), Color.parseColor("#3B5E22"), Color.parseColor("#5A6F4D"),
                Color.parseColor("#5A853C"), Color.parseColor("#FFFFFF"), Color.parseColor("#E2F1D4"),
                Color.parseColor("#84A96C"), Color.parseColor("#C5DBB0")
            );
        }
        if ("cyber".equals(themeId)) {
            return new ThemePalette(
                Color.parseColor("#080514"), Color.parseColor("#130E2B"), Color.parseColor("#211847"),
                Color.parseColor("#06B6D4"), Color.parseColor("#EC4899"),
                Color.parseColor("#EEFCFF"), Color.parseColor("#22D3EE"), Color.parseColor("#A5B4FC"),
                Color.parseColor("#EC4899"), Color.parseColor("#FFFFFF"), Color.parseColor("#231A4E"),
                Color.parseColor("#22D3EE"), Color.parseColor("#EC4899")
            );
        }
        // Default: Cozy Cream
        return new ThemePalette(
            Color.parseColor("#F5E4C8"), Color.parseColor("#FFFBF2"), Color.parseColor("#FCE7C4"),
            Color.parseColor("#B87439"), Color.parseColor("#FFFFFF"),
            Color.parseColor("#2E1D13"), Color.parseColor("#C0621F"), Color.parseColor("#7C604C"),
            Color.parseColor("#E88B42"), Color.parseColor("#FFFFFF"), Color.parseColor("#FBEAD2"),
            Color.parseColor("#F7B267"), Color.parseColor("#FFD166")
        );
    }

    // --- 24x24 Exact Workspace Pixel Cat Sprites ---
    private static final String[] POSE_IDLE = {
        "........................",
        "........................",
        "......O..........O......",
        ".....OLO........OBO.....",
        ".....OLPO......OPBO.....",
        "....OLPPOOOOOOOOPPBO....",
        "....OLLBBMBMMBMBBSSO....",
        "...OLLBBBBBBMMBBBBSSO...",
        "...OLMBGEBBBBBBGEBMSO...",
        "...OLBBEEBBWWBBEEBBSO...",
        "...OLMBBBWWPPWWBBBMSO...",
        "....OBBBWWWOOWWWBBSO....",
        ".....OOSWWWWWWWWSSO.....",
        "......OCCCCYYCCCCO......",
        ".....OLBBWWYYWWBBSO..OO.",
        ".....OLMBWWWWWWBMSO.OLBO",
        ".....OLBBWWWWWWBBSO.OMBO",
        ".....OBBMBWWWWBMBBO.OBSO",
        ".....OBBSBBBBBBBSBO.OBSO",
        ".....OSBOWWBBWWOBBBSBSO.",
        "......OOOWWOOWWOOOOOOO..",
        ".........OO..OO.........",
        ".....DDDDDDDDDDDDDD.....",
        "........................",
    };

    private static final String[] POSE_SLEEP = {
        "........................",
        "........................",
        "...................ZZZ..",
        ".....................Z..",
        "....................Z...",
        "...................ZZZ..",
        "...............ZZ.......",
        "................Z.......",
        "................ZZ......",
        ".....O......O...........",
        "....OLO....OBO..........",
        "....OLPO..OPBO..........",
        "...OLPPOOOOPPBOOOOO.....",
        "...OLLBBMMBBBOLLMBBO....",
        "..OLLBBBBBBBBSBBBMBBO...",
        "..OLBOOBBBBBOOOBBBMBSO..",
        "..OLBPPWWPPWWPPBBBBBSO..",
        "...OBBBWWWWWWBBBBBBBSO..",
        "....OOSWWWWWWBBOOOOOOO..",
        ".....OCCCCYYCCOBBMBBSO..",
        "......OOOOOOOOOSSSSSO...",
        "...............OOOOOO...",
        ".....DDDDDDDDDDDDDDD....",
        "........................",
    };

    private static final String[] POSE_PURR = {
        "........................",
        "..H.H...................",
        "..HHH...............H.H.",
        "...H................HHH.",
        ".....................H..",
        "....OLPPOOOOOOOOPPBO....",
        "....OLLBBMBMMBMBBSSO....",
        "...OLLBBBBBBMMBBBBSSO...",
        "...OLMBOOBBBBBBOOBMSO...",
        "...OLOBBOBBWWBBOBBOSO...",
        "...OLMPPWWPPWWPPBBMSO...",
        "....OBBBWWWOOWWWBBSO....",
        ".....OOSWWWWWWWWSSO.....",
        "......OCCCCYYCCCCO......",
        ".....OLBBWWYYWWBBSO.OLBO",
        ".....OLMBWWWWWWBMSO.OMBO",
        ".....OLBBWWWWWWBBSO.OBSO",
        ".....OBBMBWWWWBMBBO.OBSO",
        ".....OBBSBBBBBBBSBO.OBSO",
        ".....OSBOWWBBWWOBBBSBSO.",
        "......OOOWWOOWWOOOOOOO..",
        ".........OO..OO.........",
        ".....DDDDDDDDDDDDDD.....",
        "........................",
    };

    // Add ears back cleanly on POSE_PURR rows 2-4
    private static String[] getSpriteRows(String pose) {
        if ("sleep".equals(pose)) return POSE_SLEEP;
        if ("purr".equals(pose)) {
            String[] rows = POSE_PURR.clone();
            rows[2] = "..HHH.O..........O..H.H.";
            rows[3] = "...H.OLO........OBO.HHH.";
            rows[4] = ".....OLPO......OPBO..H..";
            return rows;
        }
        return POSE_IDLE;
    }

    private static Map<Character, Integer> getCoatColors(String coatId) {
        Map<Character, Integer> m = new HashMap<>();
        String[] hex;
        // Order: O, B, L, S, M, W, P, E, G, C, Y, H, Z, D
        switch (coatId != null ? coatId : "ginger") {
            case "tuxedo":
                hex = new String[]{"#171824","#2e3244","#4a5068","#212433","#1d202e","#f7f8fc","#f09bb0","#2f8f5b","#f4fff8","#c93b4b","#f6cf55","#ff7096","#a8c7ff","#45151722"};
                break;
            case "calico":
                hex = new String[]{"#33221f","#f7ebd9","#fffaf0","#decaa9","#d97236","#ffffff","#f4a1b3","#5c4018","#fffdf2","#3a8c7e","#f5cf58","#ff6f8e","#9bc4ff","#3d2a1d1a"};
                break;
            case "midnight":
                hex = new String[]{"#11101d","#26233d","#3d395e","#1a182b","#312c4f","#3d395e","#c47b96","#d9961a","#fff3b0","#7b4fd4","#ffe066","#ff7aa2","#b3a1ff","#4d11101d"};
                break;
            case "sakura":
                hex = new String[]{"#4a1f31","#f8a5c2","#ffd1e2","#e07aa0","#c44d7a","#fff7fa","#ff6b9d","#2a6f5b","#f5fffb","#e55284","#fde047","#ff5c8a","#f9a8d4","#384a1f31"};
                break;
            case "matcha":
                hex = new String[]{"#24331d","#8cb369","#b8d69a","#648a46","#45662d","#faf6ea","#f2a2b0","#7c4714","#fffbeb","#c84b31","#f7d154","#ff7b89","#a7f3d0","#3d24331d"};
                break;
            case "siamese":
                hex = new String[]{"#2c1e18","#f3e6d3","#fff9f0","#d4bfa3","#5c4033","#6b4c3b","#e898a8","#1d70b8","#e0f2fe","#0e9ad0","#fde047","#ff6b8b","#93c5fd","#3d2c1e18"};
                break;
            case "cyber":
                hex = new String[]{"#0a081e","#1f1b4d","#3b358c","#141136","#ec4899","#c4f1ff","#f472b6","#06b6d4","#ffffff","#ec4899","#22d3ee","#f43f5e","#38bdf8","#550a081e"};
                break;
            case "honey":
                hex = new String[]{"#422808","#f5be4f","#fde28a","#d49226","#b46e14","#fffbeb","#fb92a8","#15803d","#ecfdf5","#ea580c","#fef08a","#ff6b8b","#fde047","#40422808"};
                break;
            case "ragdoll":
                hex = new String[]{"#252a38","#f8fafc","#ffffff","#dbe4f0","#64748b","#ffffff","#f9a8d4","#2563eb","#e0f2fe","#6366f1","#facc15","#fb7185","#93c5fd","#38252a38"};
                break;
            case "ginger":
            default:
                hex = new String[]{"#36211d","#e88b42","#f7b267","#bf6228","#9c4318","#fff4e4","#f29cb0","#233d2c","#f4fff6","#d64550","#f7d154","#ff6b8b","#9ec5ff","#402b1d1a"};
                break;
        }
        char[] keys = {'O','B','L','S','M','W','P','E','G','C','Y','H','Z','D'};
        for (int i = 0; i < keys.length; i++) {
            m.put(keys[i], Color.parseColor(hex[i]));
        }
        return m;
    }

    /**
     * Renders a crisp nearest-neighbor 192x192 pixel cat Bitmap with circular pixel pad underneath.
     */
    public static Bitmap renderCatBitmap(String coatId, String pose, String themeId) {
        int scale = 8;
        int size = 24 * scale; // 192x192
        Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        Paint p = new Paint();
        p.setAntiAlias(false);

        ThemePalette tp = getThemePalette(themeId);

        // Pixelated cozy platform pad behind/under the cat
        p.setColor(tp.pillBg);
        canvas.drawRect(2 * scale, 18 * scale, 22 * scale, 23 * scale, p);
        canvas.drawRect(4 * scale, 17 * scale, 20 * scale, 24 * scale, p);

        // Draw 24x24 pixel cat
        String[] rows = getSpriteRows(pose);
        Map<Character, Integer> colors = getCoatColors(coatId);
        for (int r = 0; r < 24; r++) {
            String row = rows[r];
            for (int c = 0; c < 24; c++) {
                char ch = row.charAt(c);
                if (ch == '.') continue;
                Integer col = colors.get(ch);
                if (col == null) continue;
                p.setColor(col);
                canvas.drawRect(c * scale, r * scale, (c + 1) * scale, (r + 1) * scale, p);
            }
        }
        return bmp;
    }

    /**
     * Renders a Retro Pixel-OS / Tamagotchi console frame card background bitmap
     * with stepped pixel corners, retro header strip, and theme-specific pixel art accents.
     */
    public static Bitmap renderRetroFrameBitmap(String themeId) {
        // 120x64 pixel grid upscaled 4x -> 480x256 crisp retro frame
        int gw = 120, gh = 64, s = 4;
        Bitmap bmp = Bitmap.createBitmap(gw * s, gh * s, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bmp);
        Paint p = new Paint();
        p.setAntiAlias(false);

        ThemePalette tp = getThemePalette(themeId);

        // Stepped pixel-art outer border (classic 8-bit beveled corners!)
        p.setColor(tp.borderOuter);
        cv.drawRect(2 * s, 0, (gw - 2) * s, gh * s, p);
        cv.drawRect(0, 2 * s, gw * s, (gh - 2) * s, p);
        cv.drawRect(1 * s, 1 * s, (gw - 1) * s, (gh - 1) * s, p);

        // Inner pixel card fill
        p.setColor(tp.bgInner);
        cv.drawRect(3 * s, 2 * s, (gw - 3) * s, (gh - 2) * s, p);
        cv.drawRect(2 * s, 3 * s, (gw - 2) * s, (gh - 3) * s, p);

        // 3D Retro top-left light highlight + bottom shadow
        p.setColor(tp.borderLight);
        cv.drawRect(3 * s, 2 * s, (gw - 3) * s, 3 * s, p);
        p.setColor(tp.bgOuter);
        cv.drawRect(3 * s, (gh - 4) * s, (gw - 3) * s, (gh - 2) * s, p);

        // Retro Tamagotchi / Pixel-OS top title strip
        p.setColor(tp.topBar);
        cv.drawRect(3 * s, 3 * s, (gw - 3) * s, 11 * s, p);
        p.setColor(tp.borderOuter);
        cv.drawRect(2 * s, 11 * s, (gw - 2) * s, 12 * s, p);

        // 3 mini retro window dots in top-right of title bar
        p.setColor(tp.accent);
        cv.drawRect((gw - 15) * s, 5 * s, (gw - 12) * s, 8 * s, p);
        p.setColor(tp.decor1);
        cv.drawRect((gw - 10) * s, 5 * s, (gw - 7) * s, 8 * s, p);
        p.setColor(tp.decor2);
        cv.drawRect((gw - 5) * s, 5 * s, (gw - 3) * s, 8 * s, p);

        // Subtle pixel theme decorations in card interior
        if ("midnight".equals(themeId) || "cyber".equals(themeId)) {
            // Twinkling pixel stars / cyber grid dots
            p.setColor(tp.decor1);
            int[][] stars = {{8,16},{22,19},{106,17},{112,26},{96,20},{14,52},{108,48}};
            for (int[] st : stars) {
                cv.drawRect(st[0] * s, st[1] * s, (st[0] + 1) * s, (st[1] + 1) * s, p);
            }
            if ("cyber".equals(themeId)) {
                // Subtle cyber bottom accent stripe
                p.setColor(tp.decor2);
                cv.drawRect(4 * s, (gh - 4) * s, 44 * s, (gh - 3) * s, p);
                p.setColor(tp.decor1);
                cv.drawRect(46 * s, (gh - 4) * s, (gw - 4) * s, (gh - 3) * s, p);
            }
        } else {
            // Cozy pixel sparkles / petals / leaves in corners
            p.setColor(tp.decor2);
            int[][] dots = {{6,16},{10,19},{110,16},{106,20},{113,22},{8,54},{111,53}};
            for (int[] d : dots) {
                cv.drawRect(d[0] * s, d[1] * s, (d[0] + 2) * s, (d[1] + 2) * s, p);
            }
        }

        // Left pixel sanctuary divider box behind cat
        p.setColor(tp.bgOuter);
        cv.drawRect(4 * s, 14 * s, 42 * s, (gh - 5) * s, p);
        p.setColor(tp.borderOuter);
        cv.drawRect(4 * s, 14 * s, 42 * s, 15 * s, p);
        cv.drawRect(4 * s, (gh - 6) * s, 42 * s, (gh - 5) * s, p);
        cv.drawRect(4 * s, 14 * s, 5 * s, (gh - 5) * s, p);
        cv.drawRect(41 * s, 14 * s, 42 * s, (gh - 5) * s, p);

        return bmp;
    }
}
