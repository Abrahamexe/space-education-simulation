// The Earth as the Sun grows (ui/shows/SunLifeShow.ts): the seas sink along their measured depths and leave salt and basalt,
// the green dries up, cloud and steam close over it and are lost; under a giant Sun the ground itself melts, where and how
// far given by the heat that falls there. Heights: the paleo maps' first one (today). Colours of a dry Earth are drawn.
#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_value>

uniform sampler2D uDay;
uniform sampler2D uHeight;
uniform sampler2D uClouds;
uniform vec3 uSunV;       // to the Sun, view space
uniform vec3 uSunO;       // the same, in the globe's own axes
uniform float uSunSin;    // sine of the Sun's apparent radius
uniform vec3 uSunCol;
uniform float uDry;       // how much of the sea is gone
uniform float uGreen;
uniform float uCloud;     // cover: 0 none, 0.5 as today, 1 closed
uniform float uHeat;      // temperature where the Sun stands overhead (K)
uniform float uTime;
uniform float uR;         // the globe's radius in the scene's units

varying vec3 vObj;
varying vec3 vN;
varying vec3 vView;
varying vec2 vUv;

float km(float v) {
  float x = (v * 255.0 - 127.5) / 127.0;
  return 7.0 * x * abs(x);
}
// Light of a Sun with a size: it lights ground past the edge where its middle sets.
float lit(float c, float s) {
  if (c >= s) return c;
  if (c <= -s) return 0.0;
  return (c + s) * (c + s) / (4.0 * s);
}

void main() {
  #include <logdepthbuf_fragment>
  vec3 p = normalize(vObj);
  vFoot = length(fwidth(p));
  vec3 N = normalize(vN);
  vec3 V = normalize(-vView);
  vec2 hu = vec2(vUv.x, 1.0 - vUv.y);
  vec2 tx = vec2(1.0 / 720.0, 1.0 / 360.0);
  // The map is coarse: a soft tap, and finer relief drawn on top.
  float h = 0.4 * km(texture2D(uHeight, hu).r) + 0.15 * (km(texture2D(uHeight, hu + tx * vec2(0.7, 0.0)).r) + km(texture2D(uHeight, hu - tx * vec2(0.7, 0.0)).r) + km(texture2D(uHeight, hu + tx * vec2(0.0, 0.7)).r) + km(texture2D(uHeight, hu - tx * vec2(0.0, 0.7)).r));
  float rough = vFbm(p * 22.0, 22.0, 6) - 0.5;
  float ridge = vRidge(p * 16.0 + rough * 2.0, 24.0, 6);
  float fine = h + rough * 0.9 + (ridge - 0.35) * smoothstep(-6.0, 1.5, h) * 0.8;

  vec3 day = texture2D(uDay, vUv).rgb;
  float lum = dot(day, vec3(0.3, 0.55, 0.15));
  float sea0 = smoothstep(0.06, -0.06, h + rough * 0.1);
  // ---- Ground -------------------------------------------------------------------------
  float patchy = vFbm(p * 7.0 + 4.0, 7.0, 5);
  vec3 desert = mix(vec3(0.34, 0.19, 0.095), vec3(0.23, 0.105, 0.05), smoothstep(0.35, 0.65, patchy)) * (0.65 + 1.3 * lum);
  vec3 land = mix(desert, day, uGreen);
  vec3 basalt = mix(vec3(0.085, 0.07, 0.06), vec3(0.16, 0.115, 0.08), smoothstep(0.35, 0.7, patchy + 0.5 * rough));
  // Salt settles last, in the lowest basins and round their shores.
  float level = -7.0 * uDry * uDry * (3.0 - 2.0 * uDry) + 0.02;
  float shore = exp(-abs(fine - level) * 2.6) * smoothstep(0.03, 0.2, uDry);
  float salt = clamp(shore + smoothstep(-4.2, -5.6, h + rough) * smoothstep(0.55, 1.0, uDry), 0.0, 1.0) * (0.45 + 0.55 * ridge);
  vec3 floorC = mix(basalt, vec3(0.62, 0.58, 0.52), salt * 0.75);
  vec3 ground = mix(land, floorC, sea0);
  // ---- Water ---------------------------------------------------------------------------
  float water = smoothstep(0.05, -0.05, fine - level) * (1.0 - smoothstep(0.97, 1.0, uDry)) * mix(sea0, 1.0, step(0.02, uDry));
  float depth = max(level - fine, 0.0);
  vec3 sea = mix(vec3(0.016, 0.085, 0.10), vec3(0.004, 0.018, 0.045), smoothstep(0.05, 1.6, depth));
  vec3 col = mix(ground, sea, water);

  // ---- Heat -----------------------------------------------------------------------------
  float c = dot(p, uSunO);
  float e = lit(c, uSunSin);
  float T = uHeat * pow(max(e, 0.0), 0.25);
  float plates = vRidge(p * 6.0 + vec3(uTime * 0.004) + rough * 1.5, 7.0, 6);
  float melt = smoothstep(1350.0, 1750.0, T + (patchy - 0.5) * 260.0 - h * 26.0);
  float crack = smoothstep(1000.0, 1450.0, T) * pow(plates, 3.0);
  col = mix(col, vec3(0.03, 0.024, 0.022), max(melt, smoothstep(900.0, 1300.0, T)) * 0.85);
  float glowT = clamp((T - 1000.0) / 1700.0, 0.0, 1.0);
  vec3 ember = mix(vec3(1.0, 0.11, 0.012), vec3(1.0, 0.5, 0.13), glowT);

  // ---- Light ----------------------------------------------------------------------------
  // Relief from the slope of the fine height across the screen, in the globe's radii, 14 times too steep.
  vec3 dx = dFdx(vView) / uR;
  vec3 dy = dFdy(vView) / uR;
  float rel = 14.0 / 6371.0 * (1.0 - water) * smoothstep(0.012, 0.003, vFoot);
  vec3 r1 = cross(dy, N);
  vec3 r2 = cross(N, dx);
  float det = dot(dx, r1);
  vec3 Nr = normalize(abs(det) * N - sign(det) * rel * (dFdx(fine) * r1 + dFdy(fine) * r2));
  float dl = lit(dot(Nr, uSunV), max(uSunSin, 0.02));
  vec3 light = uSunCol * dl;
  // Cloud: today's, closing over as the seas boil off.
  float cl = texture2D(uClouds, vUv + vec2(uTime * 0.0004, 0.0)).r;
  float veil = vFbm(p * vec3(3.0, 7.0, 3.0) + vec3(uTime * 0.006, 0.0, 0.0) + rough, 7.0, 6);
  float cover = uCloud <= 0.5 ? cl * uCloud * 2.0 : mix(cl, clamp(0.62 + 0.75 * veil, 0.0, 1.0), uCloud * 2.0 - 1.0);
  float shade = lit(dot(N, uSunV), max(uSunSin, 0.03));
  vec3 lookC = col * light;
  vec3 H = normalize(uSunV + V);
  lookC += uSunCol * water * step(0.0, dot(N, uSunV)) * (pow(max(dot(N, H), 0.0), 260.0) * 1.6 + pow(max(dot(N, H), 0.0), 24.0) * 0.05);
  lookC = mix(lookC, uSunCol * vec3(0.82, 0.83, 0.85) * shade * (0.72 + 0.5 * veil * smoothstep(0.5, 1.0, uCloud)), clamp(cover, 0.0, 1.0));
  // Molten ground shines by itself.
  lookC += ember * (melt * (0.55 + 1.5 * pow(plates, 1.5)) + crack * 1.4) * (0.35 + 1.5 * glowT) * (1.0 - cover);
  gl_FragColor = vec4(lookC, 1.0);
}
