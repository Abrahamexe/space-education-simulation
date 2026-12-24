// A star's surface, by what is known of its kind (AnimatedStar.ts):
// KIND 0 giant: a handful of convection cells as wide as an orbit, hot plumes, a soft dim edge;
//      1 sunlike: fine granulation, spots with a penumbra in two belts, bright faculae at the edge;
//      2 dwarf: large cool starspots over a churning surface, ribbon flares;
//      3 hot: no convection, smooth; spun flat it is darker and cooler at the equator (gravity darkening);
//      4 white dwarf: a perfectly smooth, dense globe;
//      5 brown dwarf: banded clouds over a dull glow.
// Linear HDR: what is brighter than 1 feeds the bloom.

#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_noise>
#include <space_value>

uniform float uTime;
uniform float uBrightness;
uniform float uFade;      // 1 but where one kind passes into another
uniform vec3 uTint;       // the colour of its temperature, deepened
uniform float uSeed;
uniform float uGravity;   // how much dimmer the equator is than the poles

#define MAX_FLARES 2
uniform vec4 uFlares[MAX_FLARES];  // direction in the rotating frame, 0..1 envelope
uniform float uFlareSize;
uniform float uFlareIntensity;
uniform vec3 uFlareColor;

varying vec3 vP;
varying vec3 vNormalV;
varying vec3 vViewPos;

// Cells with dark lanes between them; 0.6 (their mean) once they are smaller than a pixel.
float cells(vec3 p, float f, float t) {
  float foot = f * vFoot;
  if (foot > 0.9) return 0.6;
  vec2 w = worley(p, t);
  float g = smoothstep(0.02, 0.4, w.y - w.x) * (1.0 - 0.35 * w.x);
  return mix(g, 0.6, smoothstep(0.3, 0.9, foot));
}

void main() {
  #include <logdepthbuf_fragment>
  vec3 p = normalize(vP);
  vFoot = length(fwidth(vP));
  float mu = clamp(dot(normalize(vNormalV), normalize(-vViewPos)), 0.0, 1.0);
  vec3 S = vec3(uSeed, uSeed * 1.7, uSeed * 0.6);
  vec3 cool = uTint * uTint * vec3(0.62, 0.5, 0.45);
  vec3 hot = mix(uTint, vec3(1.0), 0.22);
  float B = 1.0;
  vec3 c = uTint;

#if KIND == 0
  float t = uTime * 0.012;
  vec3 w = vWarp(p * 2.4 + S + t, 2.4, 4);
  vec3 q = p * 1.75 + S + w * 1.5;
  vec2 v = worley(q, t * 4.0);
  float cell = smoothstep(0.02, 0.6, v.y - v.x);
  float churn = vFbm(p * 8.0 + q * 2.0 + t * 2.0, 9.0, 6);
  float thread = vRidge(p * 5.0 + q * 1.5 - t, 6.0, 6);
  float plume = smoothstep(0.55, 0.76, vFbm(p * 1.4 + S.yzx + t * 0.7, 1.4, 4));
  B = 0.4 + 0.66 * cell * (1.0 - 0.4 * v.x) + 0.75 * (churn - 0.5) - 0.24 * thread * (1.0 - cell) + 0.6 * plume;
  B *= 0.34 + 0.66 * pow(mu, 0.7);
  vec3 gold = mix(uTint, vec3(1.0, 0.62, 0.2), 0.6);
  c = mix(cool, gold, clamp(B * 0.95, 0.0, 1.0)) * max(B, 0.05) * 1.25;
  c += mix(hot, vec3(1.0, 0.8, 0.5), 0.5) * pow(max(B - 0.85, 0.0), 1.4) * 0.9;
#elif KIND == 1 || KIND == 2
  float t = uTime;
#if KIND == 1
  float F = 62.0;
#else
  float F = 90.0;
#endif
  vec3 w = vWarp(p * 26.0 + t * 0.02, 26.0, 2);
  float gran = cells(p * F + w * 1.6, F, t * 0.5);
  // Seen whole, the plasma still churns: slow threads a tenth of the disc long.
  vec3 pw = vWarp(p * 3.2 + S + t * 0.008, 3.2, 4);
  float plasma = vRidge(p * 5.5 + pw * 3.0 + vec3(0.0, t * 0.012, 0.0), 6.5, 7);
  float mottle = vFbm(p * 13.0 + pw * 2.0 - t * 0.01, 13.0, 5);
  float limb = 0.24 + 0.76 * pow(mu, 0.62);
#if KIND == 1
  // Spots come in groups in two belts, and fade in and out over a minute or so.
  float um = 0.0;
  float pe = 0.0;
  float act = 0.0;
  float edge = (vFbm(p * 42.0, 42.0, 4) - 0.5) * 0.028;
  for (int i = 0; i < 10; i++) {
    float g = floor(float(i) * 0.5);
    float life = t / 90.0 + vHash(vec3(g, 3.0, uSeed));
    vec3 o = vHash3(vec3(g * 3.1, floor(life), 8.0 + uSeed));
    vec3 k = vHash3(vec3(float(i), floor(life) + 5.0, 2.0 + uSeed));
    float on = smoothstep(0.0, 0.2, fract(life)) * (1.0 - smoothstep(0.75, 1.0, fract(life)));
    float la = (o.x < 0.5 ? -1.0 : 1.0) * (0.14 + 0.36 * o.y) + (k.x - 0.5) * 0.06;
    float lo = o.z * 6.2831853 + mod(float(i), 2.0) * (0.09 + 0.06 * k.y);
    vec3 sp = vec3(cos(la) * sin(lo), sin(la), cos(la) * cos(lo));
    float R = (0.02 + 0.055 * k.z * k.z) * on;
    float d = length(p - sp) + edge * min(1.0, R * 24.0);
    um = max(um, smoothstep(R * 0.55, R * 0.42, d) * step(0.004, R));
    pe = max(pe, smoothstep(R * 1.08, R * 0.92, d) * step(0.004, R));
    act = max(act, on * exp(-d * d / 0.022));
  }
  B = 0.66 + 0.42 * gran + 0.55 * (plasma - 0.32) + 0.22 * (mottle - 0.5);
  B *= limb;
  B += act * pow(1.0 - mu, 1.3) * 0.7 * vRidge(p * 26.0, 26.0, 4) + act * 0.1;
  B *= mix(1.0, 0.56 + 0.3 * vNoise(p * 95.0), pe);
  B *= mix(1.0, 0.2, um);
  c = mix(cool, hot, clamp(B * 0.95, 0.0, 1.0)) * B * 1.12;
#else
  float sp = smoothstep(0.5, 0.63, vFbm(p * 2.5 + S, 2.5, 6) + 0.2 * (mottle - 0.5));
  B = 0.6 + 0.36 * gran + 0.75 * (plasma - 0.3) + 0.25 * (mottle - 0.5);
  B *= limb * mix(1.0, 0.36, sp);
  c = mix(cool * 0.9, hot, clamp(B, 0.0, 1.0)) * B * 1.15;
#endif
#elif KIND == 3
  float g = mix(1.0 - uGravity, 1.0, pow(abs(p.y), 1.3));
  B = g * (0.55 + 0.45 * mu) * (1.0 + 0.05 * (vFbm(p * vec3(3.0, 6.0, 3.0) + S + uTime * 0.01, 5.0, 5) - 0.5));
  c = mix(uTint * vec3(0.62, 0.78, 1.0), mix(uTint, vec3(1.0), 0.45), clamp(B * 1.1 - 0.15, 0.0, 1.0)) * B * 1.3;
#elif KIND == 4
  B = 0.7 + 0.3 * mu;
  c = mix(uTint, vec3(1.0), 0.3) * B * 1.7;
#else
  vec3 r = p;
  vec3 w = vWarp(r * vec3(2.4, 5.0, 2.4) + S + uTime * 0.01, 4.0, 5);
  float y = r.y + w.x * 0.16;
  float band = vFbm(vec3(y * 7.0, uSeed, 0.3), 0.1, 3);
  float cloud = vFbm(vec3(r.x * 2.6, y * 16.0, r.z * 2.6) + w * 3.0, 16.0, 6);
  // Holes in the clouds show the hotter gas below.
  float hole = smoothstep(0.5, 0.75, 0.55 * band + 0.6 * cloud);
  B = (0.16 + 0.35 * band + 0.75 * hole) * (0.35 + 0.65 * mu);
  c = mix(vec3(0.42, 0.1, 0.09), vec3(1.0, 0.36, 0.2), hole) * B;
#endif

  // Flares: bright ribbons that twist along a magnetic seam.
  for (int i = 0; i < MAX_FLARES; i++) {
    vec4 f = uFlares[i];
    if (f.w <= 0.0) continue;
    vec3 d = p - f.xyz;
    float L = length(d);
    if (L > uFlareSize * 4.0) continue;
    vec3 tx = normalize(cross(vec3(0.0, 1.0, 0.0), f.xyz));
    float x = dot(d, tx) / uFlareSize;
    float yy = dot(d, cross(f.xyz, tx)) / uFlareSize;
    float wv = 0.3 * sin(x * 3.0 + float(i) * 2.0 + uTime * 0.2) + 0.7 * (vFbm(p * 24.0, 24.0, 4) - 0.5);
    float rib = exp(-pow((yy - wv - 0.22) / 0.1, 2.0)) + 0.7 * exp(-pow((yy - wv + 0.24) / 0.08, 2.0));
    c += uFlareColor * (rib * exp(-x * x * 0.7) + 0.35 * exp(-L * L / (uFlareSize * uFlareSize))) * f.w * uFlareIntensity;
  }
  gl_FragColor = vec4(c * uBrightness, uFade);
}
