// The Earth of a past age (bodies/PaleoEarth.ts).
//
// Heights come from two maps five million years apart. Each point is first carried back along the turn of the plate
// it lies on, into both maps, so that continents travel instead of fading out here and in there. Finer than the maps
// (about 1°) the relief is drawn; plants, deserts and snow follow from latitude, height, temperature and the
// distance to the sea, and ice sheets from the atlas.

#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_planet>
#include <space_value>

precision highp sampler2DArray;
uniform sampler2D uOld0;      // the younger map
uniform sampler2D uOld1;      // the older one
uniform sampler2DArray uMove; // the turn of the ground from each map to the next
uniform sampler2DArray uIce;
uniform float uLayer;
uniform float uS;             // between the two: 0 younger, 1 older
uniform float uGreen;         // how far plants have spread over the land
uniform float uTemp;          // mean surface temperature (°C)
uniform float uFade;
uniform sampler2D uClouds;
uniform float uCloudOffset;
uniform float uCloudAltitude;
uniform float uCloudShadow;
uniform float uSpecIntensity;
uniform float uSpecPower;
uniform vec3 uSunDirObj;

varying vec2 vUv;
varying vec3 vObjPos;
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec3 vToEye;
varying vec3 vTangentW;

const float ROUND = 6.283185307;
const float MOST = 0.27925268; // 16°
const vec2 SIZE = vec2(720.0, 360.0);

vec2 mapUv(vec3 p) {
  return vec2(atan(-p.z, p.x) / ROUND + 0.5, 0.5 - asin(clamp(p.y, -1.0, 1.0)) / 3.141592654);
}
vec3 turned(vec3 p, vec3 w, float k) {
  float a = length(w) * k;
  if (abs(a) < 1e-6) return p;
  vec3 u = normalize(w);
  return p * cos(a) + cross(u, p) * sin(a) + u * dot(u, p) * (1.0 - cos(a));
}
vec3 motion(vec3 p) {
  vec3 m = (textureLod(uMove, vec3(mapUv(p), uLayer), 0.0).rgb * 255.0 - 127.5) / 127.5 * MOST;
  // The file's axes: x to 0° E on the equator, z to the north pole.
  return vec3(m.x, m.z, -m.y);
}
/** Cubic B-spline from four fetches: no facets between the map's points. */
float smoothTap(sampler2D t, vec2 uv, float lod) {
  vec2 size = SIZE / exp2(floor(lod));
  vec2 x = uv * size - 0.5;
  vec2 f = fract(x);
  x -= f;
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 a = (x - 0.5 + w1 / g0) / size;
  vec2 b = (x + 1.5 + w3 / g1) / size;
  return (textureLod(t, vec2(a.x, a.y), lod).r * g0.x + textureLod(t, vec2(b.x, a.y), lod).r * g1.x) * g0.y
       + (textureLod(t, vec2(a.x, b.y), lod).r * g0.x + textureLod(t, vec2(b.x, b.y), lod).r * g1.x) * g1.y;
}
float km(float v) {
  float x = (v * 255.0 - 127.5) / 127.0;
  return 7.0 * x * abs(x);
}

float gLod;
/** Height at a place of one map (km), with the relief the map is too coarse for. */
float height(sampler2D t, vec3 q) {
  float h = km(smoothTap(t, mapUv(q), gLod));
  float rough = vFbm(q * 26.0, 26.0, 6) - 0.5;
  // Bent before it is folded: ranges run and branch, they do not lie in cells.
  vec3 bend = vec3(rough, vFbm(q * 21.0 + 11.0, 21.0, 4) - 0.5, vFbm(q * 19.0 + 23.0, 19.0, 4) - 0.5);
  float ridge = vRidge(q * 38.0 + 3.0 + bend * 3.4, 60.0, 5) - 0.35;
  float up = max(h, 0.0);
  // Shores fray, mountains break into ridges, the deep floor keeps low hills.
  h += rough * (0.42 * exp(-abs(h) * 2.2) + 0.10 + 0.30 * smoothstep(0.2, 2.0, up) + 0.35 * smoothstep(-0.8, -3.0, h));
  h += ridge * min(up * 0.95, 1.9) * smoothstep(0.2, 1.1, up);
  return h;
}
float ground(vec3 q0, vec3 q1) {
  if (uS < 0.002) return height(uOld0, q0);
  if (uS > 0.998) return height(uOld1, q1);
  return mix(height(uOld0, q0), height(uOld1, q1), uS);
}

void main() {
  #include <logdepthbuf_fragment>
  if (cutAway(vObjPos)) discard;
  vec3 L = normalize(uSunPosW - vPosW);
  vec3 V = normalize(vToEye);
  vec3 Ng = normalize(vNormalW);
  vec3 p = normalize(vObjPos);
  vFoot = length(fwidth(p));
  gLod = clamp(log2(max(vFoot * SIZE.x / ROUND, 1e-4)), 0.0, 5.0);

  // Back along the plate's way: from here, at this age, to its place on the younger map and on the older.
  vec3 w = motion(p);
  vec3 q0 = turned(p, w, -uS);
  w = motion(q0);
  q0 = turned(p, w, -uS);
  w = motion(q0);
  q0 = turned(p, w, -uS);
  vec3 q1 = turned(p, w, 1.0 - uS);

  vec3 T;
  vec3 B;
  sphereTangents(p, T, B);
  float e = max(vFoot * 1.2, 0.00035);
  // Here, a step to the east, a step to the north. A loop the compiler cannot unroll: written out it takes seconds to compile.
  vec3 hs = vec3(0.0);
  for (int i = 0; i < 3 + vNone; i++) {
    vec3 d = i == 1 ? T * e : i == 2 ? B * e : vec3(0.0);
    hs[i] = ground(normalize(q0 + turned(d, w, -uS)), normalize(q1 + turned(d, w, 1.0 - uS)));
  }
  float h = hs.x;
  float hx = hs.y;
  float hy = hs.z;

  float land = smoothstep(-0.012, 0.012, h);
  float lat = abs(asin(clamp(p.y, -1.0, 1.0)));
  float s2 = p.y * p.y;
  // Colder towards the poles, the more so the colder the age; 6 °C less for every kilometre up.
  float temp = uTemp + 11.0 - mix(46.0, 27.0, smoothstep(14.0, 32.0, uTemp)) * s2 - 6.0 * max(h, 0.0);
  float inland = smoothstep(-2.0, 0.25, mix(km(textureLod(uOld0, mapUv(q0), 4.5).r), km(textureLod(uOld1, mapUv(q1), 4.5).r), uS));
  vec3 q = uS < 0.5 ? q0 : q1;
  float patchy = mix(vFbm(q0 * 9.0 + 5.0, 9.0, 5), vFbm(q1 * 9.0 + 5.0, 9.0, 5), uS) - 0.5;
  // Rain falls on the equator and round 55°, hardly at 25°: so today, and as long as the globe turns.
  float wet = 0.56 + 0.46 * cos(lat * 6.6) - 0.34 * inland + 0.95 * patchy - 0.05 * max(h - 1.0, 0.0);

  // ---- Land ---------------------------------------------------------------------
  vec3 sand = vec3(0.36, 0.225, 0.105);
  vec3 rust = vec3(0.235, 0.098, 0.04);
  vec3 stone = vec3(0.105, 0.078, 0.052);
  vec3 bare = mix(mix(sand, rust, smoothstep(-0.2, 0.28, patchy)), stone, smoothstep(0.15, 0.75, wet + 0.25 * smoothstep(0.8, 3.0, h)));
  vec3 forest = mix(vec3(0.032, 0.056, 0.02), vec3(0.017, 0.058, 0.009), smoothstep(8.0, 24.0, temp));
  vec3 grass = vec3(0.125, 0.125, 0.034);
  float cover = smoothstep(0.16, 0.42, wet) * smoothstep(-9.0, 2.0, temp) * uGreen;
  vec3 albedo = mix(bare, mix(grass, forest, smoothstep(0.32, 0.68, wet)), cover);
  // Steep ground sheds its soil, valleys hold it.
  float steep = length(vec2(hx - h, hy - h)) / (e * 6371.0);
  albedo = mix(albedo, stone * 1.25, smoothstep(0.05, 0.2, steep) * 0.55);
  albedo *= 0.86 + 0.28 * (vFbm(q * 60.0, 60.0, 4));
  // ---- Sea: pale over the shelves, dark over the deep --------------------------------
  float d = max(-h, 0.0);
  float warm = smoothstep(12.0, 26.0, temp);
  vec3 shelf = mix(vec3(0.012, 0.045, 0.058), vec3(0.014, 0.095, 0.108), warm);
  vec3 sea = mix(shelf, vec3(0.005, 0.021, 0.05), smoothstep(0.03, 0.4, d));
  sea = mix(sea, vec3(0.0022, 0.0075, 0.024), smoothstep(0.35, 3.2, d));
  albedo = mix(sea, albedo, land);
  // ---- Ice ------------------------------------------------------------------------------
  float ice = mix(textureLod(uIce, vec3(mapUv(q0), uLayer), 0.0).r, textureLod(uIce, vec3(mapUv(q1), uLayer + 1.0), 0.0).r, uS);
  float fray = vFbm(q * 34.0 + 9.0, 34.0, 5) - 0.5;
  ice = smoothstep(0.34, 0.62, ice + fray * 0.55);
  float snow = smoothstep(-1.0, -7.0, temp + fray * 9.0) * land;
  float white = max(ice, snow);
  albedo = mix(albedo, mix(vec3(0.60, 0.66, 0.72), vec3(0.80, 0.83, 0.86), smoothstep(-0.2, 0.5, h)), white * mix(0.86, 0.95, land));

  // ---- Light ----------------------------------------------------------------------------
  float deep = mix(0.22, 1.0, land) * mix(1.0, 0.45, white);
  vec2 slope = vec2(hx - h, hy - h) / (e * 6371.0) * mix(8.0, 26.0, smoothstep(0.0006, 0.004, vFoot)) * deep;
  slope /= 1.0 + 0.55 * length(slope);
  vec3 N = applyTangentNormal(Ng, vTangentW, normalize(vec3(-slope, 1.0)));
  float NgL = dot(Ng, L);
  float dayMask = softTerminator(NgL, 0.06);
  float diffuse = max(dot(N, L), 0.0) * dayMask;

  float cosLat = max(length(p.xz), 0.05);
  vec2 shift = vec2(dot(uSunDirObj, T) / (ROUND * cosLat), dot(uSunDirObj, B) / 3.14159265) * uCloudAltitude / max(dot(uSunDirObj, p), 0.15);
  float over = texture2D(uClouds, vUv + vec2(uCloudOffset, 0.0) + shift).r;
  float shadow = (1.0 - uCloudShadow * smoothstep(0.1, 0.8, over)) * eclipse(vPosW);

  vec3 col = albedo * uSunColor * uSunIntensity * diffuse * shadow;
  vec3 H = normalize(L + V);
  float NdotH = max(dot(Ng, H), 0.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  float glint = pow(NdotH, uSpecPower) * (0.4 + fresnel) + pow(NdotH, uSpecPower * 0.08) * 0.04;
  col += uSunColor * uSunIntensity * glint * uSpecIntensity * (1.0 - land) * (1.0 - white) * dayMask * shadow;
  col += albedo * uAmbient;
  gl_FragColor = vec4(col, uFade);
}
