// The listing shown in the code panel.
export const SRC = `
// A pop-up book, rendered entirely out of characters.
#include "glyphs.h"
#include "paper.h"

struct V { float x, y, z; };
static const V gilt{232, 186, 84}, foil{198, 152, 66};
static const V calf{40, 44, 108}, lace{68, 72, 158};
static const V moss{60, 108, 46}, sprout{122, 170, 78};
static const V stone{118, 108, 94}, soot{52, 46, 42};
static const V amber{255, 148, 52}, wick{255, 220, 128};
static const V honey{255, 204, 86}, bone{236, 226, 198};

static float tau = 6.2831853f;
static float t = 0;                    // shot time, in seconds
static int   frame = 0;

// smooth ramp between two values
static float S(float a, float b, float u) {
    float f = clamp((u - a) / (b - a), 0, 1);
    return f * f * (3 - 2 * f);
}
// a bell that peaks at zero
static float B(float u) { return expf(-u * u); }
static V mix(V a, V b, float u) { return a + (b - a) * u; }

// Every mark lands on the character grid: one glyph per cell,
// the nearest point winning the cell.
static void mark(V p, V colour, float size, float shade);
static void flare(V p, float r, float amount, V colour);

void camera() {
    float travel = S(0, 1, t / 15);
    float push = S(.94f, 1.06f, travel);
    float lift = S(.0f, 430, S(4.6f, 9.2f, t));
    eye = V{0, 60 + lift, 1560 * push};
    look = V{0, 40 + lift * .62f, 0};
    fov = 34 - 1.2f * sinf(t * .21f);
}

// ---------------------------------------------------------------- the binding
// A star dial embossed in blue calfskin, gold tooled on the turn-ins.
void binding() {
    float turn = S(3.62f, 4.42f, t);
    for (int j = 0; j < 190; j++) {
        float v = j / 189.f;
        for (int i = 0; i < 150; i++) {
            float u = i / 149.f;
            float x = (u - .5f) * 470;
            float y = (v - .5f) * 600;
            V p = V{x, y, 26};
            float grain = .78f + .34f * rnd(j * 977 + i * 131);
            V c = calf * grain;
            float edge = min(min(u, 1 - u), min(v, 1 - v));
            if (edge < .035f && edge > .012f) c = gilt * (1 + .3f * rnd(i + j));
            if (edge < .012f) c = lace * 1.1f;
            mark(rotate(p, turn), c, 5.4f + .6f * grain, grain);
        }
    }
    // corner curls, tooled by hand
    for (int k = 0; k < 4; k++) {
        float cx = (k & 1) ? .5f : -.5f, cy = (k & 2) ? .5f : -.5f;
        for (int i = 0; i < 240; i++) {
            float a = i / 240.f * 2.6f;
            float r = 26 + i * .28f;
            V p = V{cx * 470 + r * cosf(a) * .9f, cy * 600 + r * sinf(a) * .78f, 27};
            mark(rotate(p, turn), gilt, 4.2f, .9f);
        }
    }
}

// ---------------------------------------------------------------- the pages
// Fifteen leaves, fanned open. Each leaf is a sheet of rag paper.
void pages() {
    float open = S(4.45f, 6.15f, t);
    for (int k = 0; k < 15; k++) {
        float f = k / 14.f;
        float swing = S(f * .18f, 1 - (1 - f) * .18f, open);
        float a = (1 - swing) * 3.1416f + swing * (.06f + k * .012f);
        for (int j = 0; j < 140; j++) {
            float v = j / 139.f;
            for (int i = 0; i < 110; i++) {
                float u = i / 109.f;
                float x = u * 452, y = (v - .5f) * 574;
                float bow = sinf(u * 3.1416f) * 7;
                V p = V{x + 235, y, bow + 26 + k * .8f};
                V q = rotateZ(p, -235, a);
                float ink = .55f + .35f * rnd(i * 31 + j * 17 + k);
                V c = bone * ink;
                if (fabsf(sinf(v * 210)) > .93f && u > .08f && u < .94f) c = soot * .8f;
                mark(q, c, 4.6f + .4f * ink, ink);
            }
        }
    }
}

// ---------------------------------------------------------------- the star dial
// Four tooled rings, sixteen rays, a burnished sun in the middle.
void sundial() {
    for (int k = 0; k < 4; k++) {
        float r = k == 0 ? 45 : k == 1 ? 78 : k == 2 ? 129 : 150;
        for (int i = 0; i < 341; i++) {
            float f = tau * i / 341;
            float crest = .46f + .62f * B(cosf(f - t) * 3.9f);
            V ink = k == 0 ? gilt : k == 1 ? foil : gilt * (.8f + .46f * cosf(f * 36));
            float stamp = k == 0 ? 1.27f : 1.56f + .12f * sq(sinf(f));
            V p = V{r * cosf(f), r * sinf(f), 6};
            mark(p, ink * (crest + .37f), stamp, 6.57f);
        }
    }
    for (int i = 0; i < 16; i++) {
        float a = tau * i / 16;
        for (int j = 0; j < 46; j++) {
            float u = j / 45.f;
            float r = 45 + u * 102;
            float w = 1.4f * cosf(u * 1.5708f);
            V p = V{r * cosf(a) - w * sinf(a), r * sinf(a) + w * cosf(a), 6};
            mark(p, gilt * 1.15f, 4.9f, .95f);
        }
    }
    for (int i = 0; i < 1400; i++) {
        float r = sqrtf(rnd(i * 3)) * 63;
        float a = rnd(i * 7 + 1) * tau;
        mark(V{r * cosf(a), r * sinf(a), 5}, wick * (1.2f + .5f * (1 - r / 63)), 5.6f, 1.1f);
    }
}

// ---------------------------------------------------------------- the water
// A moat of dark water inside the turn-ins, lit from the chamber.
void water() {
    for (int j = 0; j < 120; j++) {
        for (int i = 0; i < 170; i++) {
            float u = i / 169.f, v = j / 119.f;
            float x = (u - .5f) * 560, z = (v - .5f) * 390;
            float r = hypotf(u - .5f, v - .5f);
            if (r < .30f) continue;
            float ripple = sinf(u * 90 + t * 2.1f) * cosf(v * 70 - t * 1.4f);
            V c = mix(V{12, 22, 54}, V{44, 92, 128}, .35f + .35f * ripple);
            mark(V{x, -3 + ripple * .8f, z}, c, 4.4f + .5f * ripple, .7f);
        }
    }
}

// ---------------------------------------------------------------- the bluff
// The mossy bluff the keep stands on, cut from the book's own pages.
void bluff() {
    float rise = S(6.05f, 7.05f, t);
    float y0 = -140 + 140 * rise;
    for (int j = 0; j < 130; j++) {
        for (int i = 0; i < 170; i++) {
            float u = i / 169.f, v = j / 129.f;
            float x = (u - .5f) * 560, z = (v - .5f) * 390;
            float tuft = 7 * sinf(u * 22) * cosf(v * 17) + 5 * sinf(u * 51 + v * 33);
            float r = hypotf(u - .5f, (v - .5f) * .75f);
            if (rnd(i * 13 + j * 7) > .35f + .65f * clamp(r * 3, 0, 1)) continue;
            V c = mix(moss, sprout, rnd(i + j * 3));
            mark(V{x, y0 + tuft, z}, c * (.75f + .55f * rnd(i * 5 + j)), 5.1f, .9f);
        }
    }
}

// ---------------------------------------------------------------- the vines
// Ivy climbs the keep; pink bloom opens on the sunlit side.
void vines() {
    float grow = S(6.55f, 8.15f, t);
    for (int k = 0; k < 6; k++) {
        float phase = k * 1.9f;
        float top = (0.55f + .45f * rnd(k * 91)) * 330 * grow;
        for (int i = 0; i < 202; i++) {
            float u = i / 201.f, y = u * top;
            float a = phase + u * 7.4f * (k % 2 ? 1 : -1);
            float R = 108 - 16 * powf(y / 330, .6f) + 3;
            V p = V{R * cosf(a), y, R * sinf(a)};
            mark(p, moss * (0.55f + .7f * rnd(i + k)), 4.6f, .85f);
            if (i % 3 == 0) mark(p + rnd3(i) * 3.2f, sprout * (.7f + .6f * rnd(i)), 4.2f, .9f);
            if (i % 11 == 0) mark(p + rnd3(i * 5) * 2.6f, V{242, 178, 198}, 4.8f, 1.1f);
        }
    }
}

// ---------------------------------------------------------------- the keep
// A drum of cut stone, courses laid one on another.
void keep() {
    float grow = S(6.55f, 8.15f, t);
    float ylim = 6 + 370 * grow;
    for (int j = 0; j < 150; j++) {
        float y = j / 149.f * 330;
        if (y > ylim) continue;
        float R = 108 - 16 * powf(y / 330, .6f);
        for (int i = 0; i < 210; i++) {
            float a = tau * i / 210;
            float course = fabsf(sinf(y * .42f)) > .965f;
            V c = course ? soot * 1.1f : stone * (.55f + .75f * rnd(i * 3 + j * 11));
            float light = .55f + .45f * powf(max(0.f, cosf(a - .4f)), 1.2f);
            mark(V{R * cosf(a), y, R * sinf(a)}, c * light, 4.9f, light);
        }
    }
}

// ---------------------------------------------------------------- the chamber
// An octagonal lantern room; the three front faces are open arches.
void chamber() {
    float open = S(7.55f, 8.55f, t);
    for (int f = 0; f < 8; f++) {
        float a0 = tau * f / 8, a1 = tau * (f + 1) / 8;
        for (int j = 0; j < 60; j++) {
            float y = 330 + j / 59.f * 140;
            if (y > 330 + 170 * open) continue;
            for (int i = 0; i < 26; i++) {
                float a = a0 + (a1 - a0) * i / 25.f;
                float rel = (a - a0) / (a1 - a0), yy = (y - 330) / 140;
                bool arch = f > 0 && f < 4 && fabsf(rel - .5f) < .34f &&
                            yy > .16f && yy < .62f + .16f * sqrtf(max(0.f, 1 - sq((rel - .5f) / .34f)));
                V c = arch ? amber * (.55f + .9f * rnd(i * 3 + j))
                           : stone * (.6f + .5f * rnd(i + j * 5));
                if (fabsf(rel) < .05f || fabsf(rel - 1) < .05f) c = gilt * .9f;
                mark(V{118 * cosf(a), y, 118 * sinf(a)}, c, 4.7f, .95f);
            }
        }
    }
    // the cornice, and the balustrade under it
    for (int k = 0; k < 3; k++)
        for (int i = 0; i < 400; i++) {
            float a = tau * i / 400;
            mark(V{(128 + k * 1.6f) * cosf(a), 330 + k * 1.2f, (128 + k * 1.6f) * sinf(a)},
                 gilt * (.8f + .35f * rnd(i + k)), 4.4f, .9f);
        }
}

// ---------------------------------------------------------------- the roof
// Eight blue-tiled slopes, ridge and eave picked out in gold.
void roof() {
    float open = S(8.0f, 9.15f, t);
    for (int f = 0; f < 8; f++) {
        float a0 = tau * f / 8 + 3.1416f / 8;
        for (int j = 0; j < 40; j++) {
            float u = j / 39.f;                      // eave -> apex
            float y = 470 + 185 * powf(u, 1.05f) * (.15f + .85f * open);
            for (int i = 0; i < 26; i++) {
                float v = i / 25.f;
                float a = a0 + tau / 8 * v;
                float R = 156 * powf(1 - u, .92f) + 2;
                V c = lace * (.65f + .35f * max(0.f, cosf(a - .6f)));
                if (v < .06f || v > .94f) c = gilt * .95f;
                if (fabsf(sinf(u * 34)) > .93f) c = foil * .55f;
                mark(V{R * cosf(a), y, R * sinf(a)}, c, 4.8f, .95f);
            }
        }
    }
    for (int k = 0; k < 70; k++)
        mark(V{0, 651 + k * .66f, 0}, gilt * (1 + .3f * rnd(k)), 4.2f, 1.f);
}

// ---------------------------------------------------------------- the figure
// A backlit cameo in the window. Only the outer contour catches the light.
void figure() {
    float on = S(8.9f, 9.7f, t);
    for (int i = 0; i < 900; i++) {
        float th = acosf(1 - 2 * rnd(i * 3)), ph = rnd(i * 7) * tau;
        V p = V{15 * sinf(th) * cosf(ph), 372 + 15 * cosf(th), 96 + 15 * sinf(th) * sinf(ph)};
        mark(p, V{9, 8, 10}, 5.2f, on);
    }
    for (int i = 0; i < 1600; i++) {
        float u = rnd(i * 11), a = rnd(i * 5) * tau;
        float r = 13 * (1 - .45f * u);
        mark(V{r * cosf(a), 360 - 46 * u, 98 + r * sinf(a) * .8f}, V{9, 8, 10}, 5.f, on);
    }
}

// ---------------------------------------------------------------- the hair
// Long hair, unbound, falling from the sill to the moss below.
void hair() {
    float fall = S(9.15f, 10.9f, t);
    for (int k = 0; k < 64; k++) {
        float f = k / 63.f * 2 - 1;
        for (int i = 0; i < 190; i++) {
            float u = i / 189.f;
            float y = 400 - 430 * powf(u, .92f);
            if (y < 420 - 460 * fall) continue;
            float width = 16 + 66 * powf(u, 1.4f);
            float x = 10 * sinf(u * 5.2f + t) * (.25f + u) + 26 * u * u + f * width * (.55f + .45f * cosf(u * 6));
            float z = 92 + 46 * sinf(u * 2.4f) * u + 40 * u * u + f * width * .55f * sinf(u * 4.4f + 1);
            float strand = .55f + .55f * fabsf(sinf(f * 34 + u * 26));
            V c = honey * (.65f + .95f * (.55f + .75f * max(0.f, cosf(f * 1.2f))) * strand);
            mark(V{x, y, z}, c, 5.1f + .5f * strand, strand);
        }
    }
}

// ---------------------------------------------------------------- the lanterns
// Paper lanterns, let go one by one, rising with the warm air.
void lantern() {
    for (int k = 0; k < 26; k++) {
        float born = 6.6f + k * .28f;
        float on = S(born, born + .6f, t);
        if (on <= 0) continue;
        float a = k * 2.4f, rad = 210 + 270 * rnd(k * 13);
        float x = sinf(a) * rad, z = -160 + 400 * rnd(k * 7);
        float y = 20 + 500 * rnd(k * 3) + 8 * sinf(t * .8f + a);
        float sc = .75f + .6f * rnd(k * 17);
        for (int i = 0; i < 240; i++) {
            float u = rnd(i * 3 + k), v = rnd(i * 7 + k) * 2 - 1;
            V c = mix(amber, wick, .35f + .5f * u);
            mark(V{x + u * 24 * sc, y + v * 18 * sc, z + u * 24 * sc}, c * (0.75f + .5f * u), 5.f * sc, on);
        }
        flare(V{x, y, z}, 34 * sc, .9f * on, amber);
    }
}

// ---------------------------------------------------------------- the locks
// Water locks and a little stair, cut into the bluff.
void locks() {
    float y = 30, x = -170;
    for (int k = 0; k < 6; k++) {
        for (int i = 0; i < 40; i++) {
            mark(V{x + i * 4.f, y + k * 9, -150}, foil * (.6f + .4f * rnd(i + k)), 4.4f, .8f);
        }
        y += 9;
    }
}

// ---------------------------------------------------------------- exposure
// The page opens on a burst of characters: the type itself takes the light.
void expose() {
    float grow = S(.32f, 1.05f, t);
    float burst = S(1.78f, 2.05f, t) * (1 - S(2.2f, 2.6f, t));
    for (int i = 0; i < 2600; i++) {
        float th = acosf(1 - 2 * rnd(i * 3)), ph = rnd(i * 7) * tau;
        float r = (30 + 300 * grow) * (.35f + .65f * powf(rnd(i * 11), .7f));
        V p = V{r * sinf(th) * cosf(ph + t * .55f), r * cosf(th), r * sinf(th) * sinf(ph + t * .55f)};
        float warm = S(.95f, 1.9f, t);
        V c = mix(V{200, 200, 210}, V{88, 62, 160}, warm) * (.55f + .45f * rnd(i * 5));
        mark(p, c, 5.6f + 1.4f * rnd(i), .35f + .65f * grow);
    }
    for (int i = 0; i < 26; i++) {
        float a = tau * i / 26;
        for (int j = 0; j < 40; j++) {
            float u = j / 39.f;
            float r = 40 + 380 * u * burst;
            mark(V{r * cosf(a), r * sinf(a) * .95f, 4}, wick * 1.4f, 5.f, burst);
        }
    }
}

void render() {
    camera();
    expose();
    binding();
    pages();
    sundial();
    water();
    bluff();
    vines();
    keep();
    chamber();
    roof();
    figure();
    hair();
    lantern();
    locks();
    present(frame);
}
`;
