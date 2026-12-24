// A nebula or galaxy as a body, for every side its photograph was not taken from (PhotoVolume.ts). Light
// is summed along the line of sight through a volume built from the picture's own colours and the
// object's structure model; the far side is modelled, not observed. Units: picture widths.
// MODEL 0 gas: threads and clouds about the depth model's layers;
//       1 disc: a tilted disc, its stars in a thick layer, young stars and dust in a thin one;
//       2 edge: a disc seen edge-on, turned about its axis;
//       3 spheroid: a ball of old stars.
// Output: light added, and what is left of the light from behind (alpha).

#include <common>
#include <logdepthbuf_pars_fragment>

precision highp sampler3D;

uniform sampler3D uN;
uniform sampler3D uFil;
uniform sampler2D uMap;
uniform sampler2D uDepth;   // layers z1, z2 and thickness, in units of uZRange
uniform sampler2D uEdge;
uniform vec3 uSky;
uniform vec3 uCamObj;
uniform vec3 uHalf;
uniform vec2 uAnchor;
uniform float uAspect;
uniform float uZRange;
uniform float uLod;         // coarser picture levels for a body small on screen
#ifdef LENS
uniform vec3 uLens;         // X-ray lens: centre and radius in device pixels
uniform float uLensOn;
#endif
uniform float uGain;
uniform float uFade;
uniform float uSteps;
uniform vec3 uSeed;
uniform float uFat;         // gas: least thickness of the bright parts
uniform float uThread;      // gas: 0 smooth .. 1 torn into threads
uniform float uDust;
uniform vec4 uDisc;         // cos, sin of the major axis; sin, cos of the inclination (spheroid: -, axis ratio)
uniform sampler2D uFace;    // disc: its light (rgb) and dust (a) seen face on
uniform float uSpan;        // half width of that map (picture widths)
uniform vec2 uBody;         // disc: bulge radius, extent; spheroid: depth, extent; edge: bulge, length

varying vec3 vObj;

const mat3 TURN = mat3(0.737, 0.328, 0.591, -0.591, 0.737, 0.328, -0.328, -0.591, 0.737);

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

float lodBase;

vec3 photo(vec2 p, float lod) {
  vec2 uv = vec2(p.x, p.y * uAspect) + 0.5;
  vec2 e = smoothstep(vec2(0.5), vec2(0.44), abs(uv - 0.5));
  return max(textureLod(uMap, clamp(uv, 0.01, 0.99), lod + lodBase).rgb - 0.9 * uSky, 0.0) * e.x * e.y;
}

// A lone star turned about the axis would draw a ring: nothing much brighter than its surroundings.
vec3 calm(vec2 p, float lod) {
  return min(photo(p, lod), photo(p, 5.0) * 1.7 + 0.002);
}

void main() {
  #include <logdepthbuf_fragment>
  lodBase = log2(float(textureSize(uMap, 0).x) / 1024.0) + uLod;
#if MODEL == 3
  // Its light is read from coarse levels anyway: coarser still, a galaxy a few pixels wide would be as dark as its sky.
  lodBase -= max(uLod - 1.2, 0.0);
#endif
  vec3 ro = uCamObj;
  vec3 rd = normalize(vObj - uCamObj);
  vec3 o = (ro - vec3(uAnchor * MID, 0.0)) / uHalf;
  vec3 d = rd / uHalf;
  float A = dot(d, d);
  float B = dot(o, d);
  float h = B * B - A * (dot(o, o) - 1.0);
  if (h <= 0.0) discard;
  h = sqrt(h);
  float tn = max((-B - h) / A, 0.0);
  float tf = (-B + h) / A;
  if (!(tf > tn)) discard;
  float dt = (tf - tn) / uSteps;
  float j = ign(gl_FragCoord.xy);
  // The disc's frame is sheared (SlicedNebula): true length along the ray.
#if MODEL == 3
  // What is left of the sky where the galaxy ends: the darkest of eight places round its outline.
  vec3 rest = vec3(9.0);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854;
    vec2 at = uAnchor + vec2(cos(a), sin(a)) * uBody.y * 0.96;
    if (max(abs(at.x), abs(at.y * uAspect)) < 0.43) rest = min(rest, photo(at, 5.0));
  }
  if (rest.r > 8.0) rest = vec3(0.0);
#endif
#if MODEL == 1
  float tanI = uDisc.z / uDisc.w;
  float ds = dt * length(vec3(rd.xy, rd.z + tanI * dot(vec2(-uDisc.y, uDisc.x), rd.xy)));
#else
  float ds = dt;
#endif
  vec3 col = vec3(0.0);
  vec3 T = vec3(1.0);
  for (int i = 0; i < 128; i++) {
    if (float(i) >= uSteps) break;
    vec3 p = ro + rd * (tn + (float(i) + j) * dt);
    vec3 em = vec3(0.0);
    vec3 ab = vec3(0.0);
#if MODEL == 0
    float rim = 1.0 - smoothstep(0.62, 1.0, length(p / uHalf));
    if (rim <= 0.0) continue;
    vec3 q = TURN * p + uSeed;
    vec3 w = texture(uN, q * 0.62).xyz - 0.5;
    vec3 w2 = texture(uN, q * 1.7 + 0.4).xyz - 0.5;
    vec2 at = p.xy + (w.xy * 0.13 + w2.xy * 0.05) * uThread;
    vec2 uv = vec2(at.x, at.y * uAspect) + 0.5;
    vec4 D = texture2D(uDepth, clamp(uv, 0.0, 1.0));
    float edge = smoothstep(0.08, 0.6, texture2D(uEdge, clamp(uv + w2.xy * 0.08, 0.0, 1.0)).r) * rim;
    // No trace of the picture's rectangle.
    edge *= 1.0 - smoothstep(0.36, 0.56, length(uv - 0.5) + w.x * 0.22 + w2.y * 0.1);
    if (edge < 0.004) continue;
    vec3 wide = photo(at, 5.0);
    float L = dot(wide, vec3(0.34, 0.46, 0.2));
    float z = p.z + w.z * uFat * 0.9;
    float th = max(D.z * uZRange, uFat * (0.25 + 1.15 * sqrt(min(L, 1.0))) * (0.7 + w2.z * 1.2));
    float g1 = (z - D.x * uZRange) / th;
    float g2 = (z - D.y * uZRange) / th;
    float g = 0.5 * (exp(-0.5 * g1 * g1) + exp(-0.5 * g2 * g2)) / (th * 2.5066);
    if (g * th < 0.004) continue;
    vec3 wq = q * 0.8 + w * 0.22;
    float a = smoothstep(0.2, 0.68, texture(uFil, wq).x);
    float b = smoothstep(0.2, 0.7, texture(uFil, wq.yzx * 2.7 + 0.3).x);
    float c = smoothstep(0.32, 0.68, texture(uN, wq * 0.9 + 0.17).x);
    float f3 = smoothstep(0.22, 0.7, texture(uFil, wq.zxy * 6.1 + w2 * 0.12 + 0.7).x);
    float n = a * a * 0.5 + b * b * 0.36 + f3 * f3 * 0.3;
    // Off the picture's own plane its fine detail would be drawn out into streaks: it scatters with depth.
    vec3 pc = mix(photo(at + (w2.xy * 0.2 + w.yx * 0.16 + (vec2(b, f3) - 0.4) * 0.05) * uThread, mix(2.6, 4.3, uThread)), wide, 0.3);
    pc *= mix(1.0, 0.3 + 2.1 * f3 * (0.4 + b), uThread);
    float dens = g * edge * mix(1.0, (0.03 + 5.2 * pow(n, 2.4) + 0.5 * c * c) * (0.35 + 0.95 * c), uThread);
    em = pc * dens;
    // Dust threads through the gas and stands dark before it.
    float du = smoothstep(0.42, 0.72, texture(uN, wq.zxy * 1.3 + 0.61).y) * (0.25 + 1.5 * b) * edge * g * uDust;
    ab = vec3(0.7, 1.0, 1.4) * (du * 6.5 + dens * L * 0.35);
#elif MODEL == 1
    float y = p.z * uDisc.w; // height over the disc's plane
    vec2 f = p.xy - p.z * uDisc.z * uDisc.w * vec2(uDisc.y, -uDisc.x);
    vec2 k = f - uAnchor;
    float R = length(vec2(dot(k, uDisc.xy), dot(k, vec2(-uDisc.y, uDisc.x)) / uDisc.w));
    float m = 1.0 - smoothstep(uBody.y * 0.62, uBody.y * 1.03, R);
    if (m <= 0.0) continue;
    float bu = exp(-R * R / (uBody.x * uBody.x * 2.2));
    float hs = mix(0.0065 + 0.008 * R, uBody.x * 0.75, bu);
    // No layer thinner than the steps through it: they would show as stripes.
    float least = 0.7 * dt * abs(rd.z) * uDisc.w;
    hs = max(hs, least);
    float s = 1.0 / cosh(min(abs(y) / hs, 9.0));
    if (s < 0.004) continue;
    // The disc seen face on, worked out from the picture (discface.frag).
    vec2 P = vec2(dot(k, uDisc.xy), dot(k, vec2(-uDisc.y, uDisc.x)) / uDisc.w);
    vec2 fuv = P / (2.0 * uSpan) + 0.5;
    vec4 face = textureLod(uFace, fuv, uLod);
    vec3 wide = textureLod(uFace, fuv, uLod + 3.6).rgb;
    vec3 q = vec3(P, y) + uSeed;
    // Small on screen the clouds are finer than a pixel: their mean.
    float blur = clamp(uLod / 2.5, 0.0, 1.0);
    float n = mix(smoothstep(0.22, 0.66, texture(uFil, q * 5.5).x), 0.45, blur);
    float c = mix(smoothstep(0.3, 0.7, texture(uN, q * 9.0).x), 0.5, blur);
    // Old stars in the thick layer; clusters and glowing hydrogen close to the plane.
    vec3 young = max(face.rgb - wide * 0.85, 0.0);
    vec3 old = min(face.rgb, wide * 1.1) * 0.6 + wide * 0.4;
    float thin = max(0.0032 + 0.003 * n, least);
    float s1 = 1.0 / cosh(min(abs(y) / thin, 9.0));
    em = (old * s * s * (0.7 + 0.6 * c) / (2.0 * hs) + young * s1 * s1 * (0.3 + 1.4 * c) / (2.0 * thin) * 0.8) * m;
    float hd = 0.003 + 0.005 * n;
    float hdw = max(hd, least);
    float dz = sqrt(hd / hdw) / cosh(min(abs(y) / hdw, 9.0));
    ab = vec3(0.7, 1.0, 1.4) * (face.a * dz * dz * (0.2 + 2.2 * n * n) * 60.0 * uDust * m) + dot(em, vec3(0.3)) * 0.35;
#elif MODEL == 2
    vec2 k = p.xy - uAnchor;
    float u = dot(k, uDisc.xy);
    float v = dot(k, vec2(-uDisc.y, uDisc.x));
    float R = length(vec2(u, p.z));
    float m = 1.0 - smoothstep(uBody.y * 0.95, uBody.y * 1.25, R);
    if (m <= 0.0) continue;
    // Turned about the axis: the picture's two halves, each at this distance from the centre.
    vec2 e = uDisc.xy;
    vec2 up = vec2(-e.y, e.x);
    float side = smoothstep(-0.7, 0.7, u / max(R, 1e-3));
    float n = texture(uN, vec3(u, v * 4.0, p.z) * 3.0 + uSeed).x;
    vec3 c = mix(calm(uAnchor - e * R + up * v, 2.0), calm(uAnchor + e * R + up * v, 2.0), side);
    // In the plane, arms and dust as a disc turning at this rate would have them (discface.frag).
    vec4 face = textureLod(uFace, vec2(u, p.z) / (2.0 * uSpan) + 0.5, uLod);
    float flat1 = exp(-v * v / (0.0009 + 0.004 * R * R));
    float least = 0.7 * dt * abs(dot(rd.xy, up));
    float hd = max(0.004 + 0.006 * n, least);
    float dz = 1.0 / cosh(min(abs(v) / hd, 9.0));
    em = c * m * (0.55 + 0.9 * n) / (3.1416 * (0.72 * R + 0.035)) * mix(vec3(1.0), face.rgb * 1.25, flat1);
    ab = vec3(0.7, 1.0, 1.4) * (face.a * dz * dz * (0.004 / hd) * (0.1 + 2.0 * n * n) * 24.0 * uDust * m) + dot(em, vec3(0.3)) * 0.3;
#else
    vec2 k = p.xy - uAnchor;
    float zz = p.z / uBody.x;
    vec2 e = uDisc.xy;
    vec2 g = vec2(-e.y, e.x);
    // Distance from the centre along the major axis of the shell through this point.
    float R = length(vec3(dot(k, e), dot(k, g) / uDisc.w, zz));
    float m = 1.0 - smoothstep(uBody.y * 0.7, uBody.y, R);
    if (m <= 0.0) continue;
    // The mean light of that shell, from the places in the frame; one that a foreground star
    // brightens counts no more than its darkest fellow allows.
    vec3 mean = vec3(0.0);
    vec3 c4[4];
    float w4[4];
    float low = 9.0;
    for (int n = 0; n < 4; n++) {
      vec2 at = uAnchor + (n < 2 ? e * R : g * R * uDisc.w) * (n % 2 == 0 ? 1.0 : -1.0);
      vec2 in4 = smoothstep(vec2(0.47), vec2(0.42), abs(vec2(at.x, at.y * uAspect)));
      w4[n] = in4.x * in4.y;
      c4[n] = w4[n] > 0.0 ? max(photo(at, 4.6) - rest, 0.0) : vec3(0.0);
      if (w4[n] > 0.5) low = min(low, dot(c4[n], vec3(0.34)));
    }
    float sum = 1e-3;
    for (int n = 0; n < 4; n++) {
      float l = dot(c4[n], vec3(0.34));
      mean += c4[n] * min(1.0, (1.7 * low + 0.003) / max(l, 1e-4)) * w4[n];
      sum += w4[n];
    }
    mean /= sum;
    // Loose clouds of stars, as grainy from the side as the picture is from here.
    float lump = 0.55 + 0.9 * smoothstep(0.3, 0.7, texture(uN, (vec3(k, zz) + uSeed) * 3.4).x);
    vec2 in1 = smoothstep(vec2(0.47), vec2(0.42), abs(vec2(p.x, p.y * uAspect)));
    vec3 here = max(calm(uAnchor + k, 2.6) - rest, 0.0);
    em = mix(mean * mix(1.0, lump, uThread), here, exp(-zz * zz / 0.0016) * in1.x * in1.y * smoothstep(0.15, 0.7, abs(rd.z))) * m / (3.1416 * uBody.x * (0.8 * R + 0.012));
    ab = vec3(dot(em, vec3(0.3)) * 0.12);
#endif
    col += T * em * ds;
    T *= exp(-ab * ds);
    if (T.g < 0.01) break;
  }
  col *= uGain;
  // Long paths along a disc add up: held back softly, colours kept.
#if MODEL == 0
  col *= 0.62;
  col = max(mix(vec3(dot(col, vec3(0.3, 0.5, 0.2))), col, 1.12), 0.0);
  col /= 1.0 + 0.95 * max(col.r, max(col.g, col.b));
#else
  col /= 1.0 + 0.45 * max(col.r, max(col.g, col.b));
#endif
  float fade = uFade;
#ifdef LENS
  if (uLensOn > 0.5) fade *= mix(1.0, 0.06, 1.0 - smoothstep(uLens.z - 1.5, uLens.z + 1.5, length(gl_FragCoord.xy - uLens.xy)));
#endif
  col *= fade;
  float t = mix(1.0, dot(T, vec3(0.34, 0.4, 0.26)), fade);
  if (isnan(col.r + col.g + col.b + t)) discard;
  gl_FragColor = vec4(col, t);
}
