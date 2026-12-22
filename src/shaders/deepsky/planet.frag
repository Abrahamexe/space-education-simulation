// Exoplanet, lit by its star. Everything is computed from the planet's own numbers (planetLook.ts:
// temperature, density, atmosphere, a seed from its name): relief with real shading, craters, lava,
// seas, ice, layered clouds with their shadow, jet streams and storms. Representative: no exoplanet
// surface has been imaged. Works in the planet's own frame (unit sphere, +Y its spin axis).
// TYPE: 0 lava, 1 barren, 2 temperate, 3 eyeball, 4 icy, 5 subNeptune, 6 giant, 7 hotJupiter.

#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_value>

uniform vec3 uTint;
uniform float uSeed;
uniform float uGlow;
uniform float uIce;    // 0..1, planetLook.ts
uniform float uOcean;
uniform float uCloud;
uniform float uAtm;
uniform float uTeq;    // equilibrium temperature, K
uniform float uTime;
uniform vec3 uLightColor;
uniform vec3 uSun;     // towards the star (unit)
uniform vec3 uCam;     // camera, planet radii

varying vec3 vP;

vec3 S; // seed offset

vec3 turnY(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
}

// Colour and strength of glowing matter at a temperature.
vec3 heat(float K) {
  float x = clamp((K - 950.0) / 3300.0, 0.0, 1.0);
  return vec3(1.0, 0.1 + 0.74 * x, 0.015 + 0.7 * x * x) * pow(x, 1.5) * 0.85;
}

// One crater per cell at most, wholly inside it: height, −1 (floor) .. 0.35 (rim).
float crater(vec3 p, float f, float dens) {
  float w = 1.0 - smoothstep(0.1, 0.3, f * vFoot);
  if (w <= 0.0) return 0.0;
  p = p * f + S;
  vec3 i = floor(p);
  vec3 o = vHash3(i + 5.0);
  if (o.x > dens) return 0.0;
  float R = 0.12 + 0.2 * o.y * o.y;
  vec3 c = 0.5 + (vHash3(i + 11.0) - 0.5) * (1.0 - 3.0 * R);
  float d = length(fract(p) - c) / R;
  float bowl = d < 1.0 ? max(d * d - 1.0, -0.62) : 0.0;
  float rim = exp(-pow((d - 1.0) * 4.5, 2.0)) * 0.34;
  return (bowl + rim) * R * 3.0 * w;
}

#if TYPE <= 4
float height(vec3 p) {
#if TYPE == 0
  vec3 q = p * 2.4 + S + 0.6 * vWarp(p * 2.0 + S, 2.0, 3);
  return vFbm(q, 2.4, 7) * 0.7 + 0.45 * vRidge(q * 1.7, 4.0, 5) - 0.25 * vRidge(q * 2.6 + 4.0, 6.2, 4);
#elif TYPE == 1
  vec3 q = p * 1.7 + S + 0.5 * vWarp(p * 1.6 + S, 1.6, 3);
  float h = vFbm(q, 1.7, 8) * 0.95 + 0.35 * vRidge(q * 2.2, 3.7, 6);
  // Air wears craters down and buries them.
  float k = mix(0.36, 0.1, smoothstep(0.0, 0.7, uAtm));
  h += k * (crater(p, 2.6, 0.55) + 0.6 * crater(V_TURN * p, 6.1, 0.6) + 0.34 * crater(p.zxy, 14.0, 0.65) + 0.18 * crater(V_TURN * p.yzx, 33.0, 0.7));
  return h;
#elif TYPE == 4
  vec3 q = p * 2.0 + S + 0.5 * vWarp(p * 1.8 + S, 1.8, 3);
  float crack = pow(vRidge(q * 1.3, 2.6, 6), 3.0);
  return vFbm(q, 2.0, 7) * 0.45 - 0.3 * crack + 0.1 * crater(p, 5.0, 0.35);
#else
  vec3 q = p * 1.35 + S + 0.55 * vWarp(p * 1.5 + S, 1.5, 4);
  float c = vFbm(q, 1.35, 9);
  // Mountain chains where the land already stands high.
  return c + 0.24 * smoothstep(0.48, 0.66, c) * vRidge(q * 3.4, 4.6, 7);
#endif
}
#endif

#if TYPE == 2 || TYPE == 3
float clouds(vec3 p) {
  if (uCloud <= 0.0) return 0.0;
  vec3 r = turnY(p, uTime * 0.006);
  // Weather: big swirls drawn out along the parallels, broken into streets and cells.
  vec3 w = vWarp(r * vec3(1.7, 2.6, 1.7) + S.yzx, 2.0, 4);
  vec3 q = r * vec3(2.1, 3.3, 2.1) + S.zxy + w * 2.1 + vec3(0.0, uTime * 0.003, 0.0);
  float c = 0.62 * vFbm(q, 2.6, 8) + 0.38 * vRidge(q * 1.9 + w, 5.0, 6);
  float cut = mix(0.62, 0.34, uCloud);
  return smoothstep(cut, cut + 0.2, c);
}
#endif

#if TYPE >= 5
// Jet streams: the colour of a latitude, torn by eddies where the jets shear, and a few long-lived storms.
vec3 gas(vec3 p, out float tex) {
  vec3 r = turnY(p, uTime * 0.004);
  float spot = 0.0;
#if TYPE != 5
  for (int i = 0; i < 6; i++) {
    vec3 o = vHash3(vec3(float(i) * 3.7, 1.3, 9.1) + S);
    float la = (o.x - 0.5) * 1.7;
    float lo = o.y * 6.2831853;
    float R = (0.05 + 0.13 * o.z * o.z) * (TYPE == 7 ? 1.7 : 1.0);
    vec3 c = vec3(cos(la) * cos(lo), sin(la), cos(la) * sin(lo));
    vec3 d = r - c;
    d.y *= 1.9;
    float k = 1.0 - smoothstep(0.0, R, length(d));
    if (k <= 0.0) continue;
    // Wound up like a whirlpool.
    float a = 4.2 * k * k;
    r = r * cos(a) + cross(c, r) * sin(a) + c * dot(c, r) * (1.0 - cos(a));
    spot = max(spot, k * step(0.35, o.z));
  }
#endif
#if TYPE == 7
  float K = 3.6;
#elif TYPE == 5
  float K = 5.0;
#else
  float K = 10.0;
#endif
  vec3 e = vec3(r.x, r.y * 2.6, r.z);
  vec3 w = vWarp(e * 2.6 + S + vec3(0.0, uTime * 0.004, 0.0), 3.0, 5);
  float y = r.y + w.x * 0.13 + (vFbm(e * 7.0 + w * 3.0 + S, 8.0, 5) - 0.5) * 0.055;
  float band = vFbm(vec3(y * K, S.x * 3.0, 0.5), 0.1, 3);
  float fine = vFbm(vec3(r.x * 1.6 + w.y, y * 30.0, r.z * 1.6 + w.z) + S, 30.0, 5);
  float curl = vRidge(vec3(r.x * 5.0, y * 13.0, r.z * 5.0) + w * 5.0 + S, 12.0, 6);
  tex = 0.55 * fine + 0.45 * curl;
#if TYPE == 5
  // Deep haze: the bands show faintly through it.
  vec3 c = mix(uTint * vec3(0.52, 0.66, 0.86), uTint * 1.04, smoothstep(0.3, 0.68, band));
  c *= 0.86 + 0.28 * fine;
  float wisp = smoothstep(0.52, 0.8, curl) * smoothstep(0.35, 0.6, band);
  return mix(c, vec3(0.95), 0.32 * wisp);
#else
  vec3 zone = mix(uTint, vec3(1.0, 0.97, 0.9), 0.35) * 0.95;
  vec3 belt = uTint * uTint * vec3(0.62, 0.45, 0.34);
  vec3 deep = uTint * vec3(0.44, 0.5, 0.62);
  vec3 c = mix(belt, zone, smoothstep(0.36, 0.62, band));
  c = mix(c, deep, smoothstep(0.62, 0.95, abs(r.y)) * 0.7);
  c *= 0.62 + 0.76 * tex;
  c = mix(c, zone * 1.1, smoothstep(0.42, 0.7, curl) * 0.35);
  return mix(c, mix(vec3(0.72, 0.34, 0.2) * uTint, zone, 0.25), spot * 0.7);
#endif
}
#endif

void main() {
  #include <logdepthbuf_fragment>
  vec3 p = normalize(vP);
  vFoot = length(fwidth(vP));
  S = vec3(uSeed * 37.0, fract(uSeed * 71.0) * 29.0, fract(uSeed * 131.0) * 23.0);
  vec3 v = normalize(uCam - p);
  vec3 n = p;
  float ndl0 = dot(p, uSun);
  vec3 base = vec3(0.0);
  vec3 emit = vec3(0.0);
  vec3 atm = vec3(0.0);
  float shade = 1.0;
  float cloud = 0.0;

#if TYPE <= 4
  // Slope of the relief, from three neighbouring heights.
  float e = max(vFoot * 1.2, 0.0012);
  vec3 tx = normalize(abs(p.y) < 0.95 ? cross(vec3(0.0, 1.0, 0.0), p) : cross(vec3(1.0, 0.0, 0.0), p));
  vec3 ty = cross(p, tx);
  float h = 0.0;
  float hx = 0.0;
  float hy = 0.0;
  for (int i = 0; i < 3 + vNone; i++) {
    float x = height(i == 0 ? p : normalize(p + (i == 1 ? tx : ty) * e));
    if (i == 0) h = x;
    else if (i == 1) hx = x;
    else hy = x;
  }
  vec2 slope = vec2(hx - h, hy - h) / e;
#endif

#if TYPE == 0
  n = normalize(p - 0.12 * (tx * slope.x + ty * slope.y));
  // Under the star a sea of melt; crust with glowing seams further round, going out towards the night.
  float day = ndl0 + 0.22 * (vFbm(p * 3.0 + S, 3.0, 5) - 0.5);
  float melt = smoothstep(0.25, 0.8, day) * uGlow;
  vec3 q = p * 4.2 + S + 0.9 * vWarp(p * 3.0 + S + uTime * 0.004, 3.0, 4);
  float seam = pow(vRidge(q, 4.2, 6), 2.6);
  float low = smoothstep(0.62, 0.42, h);
  float molten = clamp(melt * (0.35 + 0.9 * low) + seam * (0.35 + 0.9 * low) * uGlow, 0.0, 1.0);
  float plate = vFbm(q * 2.3, 9.0, 6);
  base = uTint * (0.16 + 0.42 * h) * (0.7 + 0.6 * plate) * (1.0 - 0.8 * molten);
  float T = mix(700.0, max(uTeq * 1.35, 1500.0), pow(molten, 0.7)) * (0.86 + 0.24 * plate);
  emit = heat(T) * smoothstep(0.05, 0.5, molten);
  atm = vec3(1.0, 0.5, 0.25);
#elif TYPE == 1
  n = normalize(p - 0.2 * (tx * slope.x + ty * slope.y));
  float big = vFbm(p * 1.9 + S.zxy, 1.9, 6);
  float dusty = vFbm(p * 9.0 + S, 9.0, 6);
  vec3 dark = uTint * vec3(0.34, 0.31, 0.3);
  vec3 bright = mix(uTint, vec3(0.8, 0.74, 0.66), 0.3);
  base = mix(dark, bright, smoothstep(0.34, 0.68, 0.45 * big + 0.4 * h + 0.25 * dusty)) * 0.85;
  // Fresh ejecta.
  base *= 0.82 + 0.36 * dusty;
  atm = vec3(0.9, 0.68, 0.48);
#elif TYPE == 2 || TYPE == 3
  float sea = mix(0.4, 0.6, uOcean);
  float land = smoothstep(sea, sea + 0.008, h);
  float alt = clamp((h - sea) / 0.26, 0.0, 1.0);
  n = normalize(p - 0.2 * land * (tx * slope.x + ty * slope.y));
  float soil = vFbm(p * 5.0 + S, 5.0, 7);
  float wide = vFbm(p * 1.8 + S.yzx, 1.8, 4);
  // Mineral colours only (no green: nothing says these worlds have plants).
  vec3 low = mix(vec3(0.27, 0.2, 0.14), vec3(0.52, 0.36, 0.22), smoothstep(0.35, 0.65, wide));
  vec3 ground = mix(low, vec3(0.42, 0.37, 0.32), smoothstep(0.25, 0.7, alt)) * (0.55 + 0.9 * soil);
  float depth = clamp((sea - h) / 0.16, 0.0, 1.0);
  vec3 water = mix(vec3(0.03, 0.17, 0.24), vec3(0.004, 0.022, 0.075), pow(depth, 0.45));
  // Ice: polar caps by temperature, snow on the heights; on a locked world everywhere but under the star.
  float cold;
#if TYPE == 3
  cold = 1.0 - smoothstep(0.22, 0.52, ndl0 + 0.24 * (vFbm(p * 5.0 + S, 5.0, 6) - 0.5));
#else
  float capAt = mix(1.02, 0.18, uIce);
  cold = smoothstep(capAt, capAt + 0.05, abs(p.y) + 0.2 * (vFbm(p * 4.0 + S, 4.0, 7) - 0.5) + 0.12 * alt * land);
#endif
  float floe = pow(vRidge(p * 9.0 + S, 9.0, 6), 2.2);
  vec3 ice = mix(vec3(0.72, 0.82, 0.9), vec3(0.93, 0.95, 0.97), soil) * (1.0 - 0.4 * floe * (1.0 - land));
  float snow = max(cold, smoothstep(0.72, 0.95, alt + 0.3 * uIce) * step(0.15, uIce));
  base = mix(mix(water, ground, land), ice, snow);
  // The clouds' shadow falls a little to the side away from the star.
  float shadow = 0.0;
  for (int i = 0; i < 2 + vNone; i++) {
    float x = clouds(i == 0 ? p : normalize(p + uSun * 0.022));
    if (i == 0) cloud = x;
    else shadow = x;
  }
#if TYPE == 3
  cloud *= smoothstep(-0.25, 0.35, ndl0);
#endif
  cloud *= min(1.0, uCloud * 1.7);
  shadow *= min(1.0, uCloud * 1.7);
  shade = 1.0 - 0.5 * shadow * (1.0 - cloud);
  // Sunlight glinting off open water.
  vec3 hv = normalize(uSun + v);
  float gl = pow(max(dot(p, hv), 0.0), 700.0) * 0.5 + pow(max(dot(p, hv), 0.0), 60.0) * 0.03;
  emit += uLightColor * gl * (1.0 - land) * (1.0 - snow) * (1.0 - cloud) * smoothstep(0.0, 0.2, ndl0);
  atm = vec3(0.3, 0.52, 1.0);
#elif TYPE == 4
  n = normalize(p - 0.17 * (tx * slope.x + ty * slope.y));
  vec3 q = p * 2.6 + S + 0.55 * vWarp(p * 1.8 + S, 1.8, 4);
  float crack = pow(vRidge(q, 2.6, 7), 3.2);
  float grain = vFbm(p * 8.0 + S, 8.0, 7);
  float patchy = smoothstep(0.42, 0.62, vFbm(p * 2.2 + S.zxy, 2.2, 6));
  base = mix(uTint * vec3(0.62, 0.7, 0.8), vec3(0.92, 0.95, 0.98), 0.35 + 0.65 * patchy) * (0.72 + 0.5 * grain);
  base = mix(base, vec3(0.4, 0.25, 0.17), min(1.0, crack * 1.5) * 0.65);
  atm = uTint * 0.5;
#else
  // Cloud tops stand in relief: looked up twice, here and a little towards the star.
  float t = 0.0;
  float t2 = 0.0;
  float a = max(vFoot * 1.5, 0.004);
  vec3 side = normalize(uSun - p * ndl0 + 1e-4);
  for (int i = 0; i < 2 + vNone; i++) {
    float x;
    vec3 g = gas(i == 0 ? p : normalize(p + side * a), x);
    if (i == 0) {
      base = g;
      t = x;
    } else t2 = x;
  }
  shade = clamp(1.0 + (t - t2) / a * (TYPE == 5 ? 0.012 : 0.03), 0.65, 1.35);
#if TYPE == 7
  // Measured hot Jupiters are darker than coal; what they show is mostly their own glow, hottest a
  // little east of the point under the star.
  base *= 0.6 * (1.0 - 0.7 * smoothstep(2200.0, 3600.0, uTeq));
  vec3 hot = normalize(turnY(uSun, 0.35));
  float d = 0.5 + 0.5 * dot(p, hot);
  float K = uTeq * mix(0.72, 1.28, pow(d, 0.8)) * (0.93 + 0.16 * t);
  emit = heat(K) * (0.6 + 0.8 * t);
  atm = mix(vec3(0.75, 0.4, 0.25), vec3(1.0, 0.85, 0.7), smoothstep(1800.0, 3800.0, uTeq));
#elif TYPE == 6
  atm = uTint * 0.5;
#else
  atm = mix(uTint, vec3(0.6, 0.8, 1.0), 0.4);
#endif
#endif

  float ndl = dot(n, uSun);
  // The relief may not light up what the globe itself keeps in the dark.
  float diff = max(ndl, 0.0) * smoothstep(-0.06, 0.1, ndl0) * shade;
  float ndv = max(dot(p, v), 0.0);
#if TYPE >= 5
  // Clouds all the way down: darker towards the edge.
  diff *= mix(0.6, 1.0, sqrt(ndv));
#endif
  vec3 c = base * (diff + 0.012);
#if TYPE == 2 || TYPE == 3
  vec3 cl = vec3(0.92, 0.94, 0.97) * (max(ndl0, 0.0) * (0.8 + 0.3 * cloud) + 0.012);
  c = mix(c, cl, cloud * 0.94);
#endif
  c = c * uLightColor + emit;
  float rim = pow(1.0 - ndv, 3.2);
  float veil = uAtm * smoothstep(-0.18, 0.35, ndl0);
  c += atm * veil * (rim * 0.75 + 0.03) * uLightColor * (0.35 + 0.65 * max(ndl0, 0.0));
  gl_FragColor = vec4(c, 1.0);
}
