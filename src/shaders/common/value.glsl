// Value noise for the procedural planets and stars of the galaxy view: cheaper than simplex noise, and
// every octave fades to its mean before it gets smaller than a pixel (vFoot: size of a pixel on the unit sphere).

float vFoot = 0.0;
// Always 0, which the compiler cannot know: it then keeps the loops below as loops. Written out in full
// (every octave of every call) one planet took an integrated graphics card over ten seconds to compile.
uniform int vNone;
const mat3 V_TURN = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);

float vHash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

vec3 vHash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

float vNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(vHash(i), vHash(i + vec3(1, 0, 0)), f.x), mix(vHash(i + vec3(0, 1, 0)), vHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(vHash(i + vec3(0, 0, 1)), vHash(i + vec3(1, 0, 1)), f.x), mix(vHash(i + vec3(0, 1, 1)), vHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

// Sum of octaves, 0..1. p: unit-sphere position times the first frequency f.
float vFbm(vec3 p, float f, int n) {
  float a = 0.5;
  float s = 0.0;
  float t = 0.0;
  for (int i = 0; i < n + vNone; i++) {
    float w = 1.0 - smoothstep(0.35, 0.9, f * vFoot);
    s += a * (w > 0.0 ? mix(0.5, vNoise(p), w) : 0.5);
    t += a;
    p = V_TURN * p * 2.03 + 7.1;
    f *= 2.03;
    a *= 0.5;
  }
  return s / t;
}

// Ridged sum of octaves, 0..1: bright threads.
float vRidge(vec3 p, float f, int n) {
  float a = 0.5;
  float s = 0.0;
  float t = 0.0;
  float g = 1.0;
  for (int i = 0; i < n + vNone; i++) {
    float w = 1.0 - smoothstep(0.35, 0.9, f * vFoot);
    float v = 0.35;
    if (w > 0.0) {
      v = 1.0 - abs(2.0 * vNoise(p) - 1.0);
      v = mix(0.35, v * v, w);
    }
    s += a * v * g;
    t += a;
    g = clamp(v * 1.6, 0.0, 1.0);
    p = V_TURN * p * 2.1 + 3.3;
    f *= 2.1;
    a *= 0.55;
  }
  return s / t;
}

vec3 vWarp(vec3 p, float f, int n) {
  vec3 r = vec3(-0.5);
  for (int k = 0; k < 3 + vNone; k++) {
    float at = k == 0 ? 0.0 : k == 1 ? 7.7 : 15.3;
    r += vFbm(p + at, f, n) * vec3(equal(ivec3(k), ivec3(0, 1, 2)));
  }
  return r;
}
