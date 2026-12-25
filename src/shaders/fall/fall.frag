// The view of one falling into a black hole. Every ray was followed back beforehand (physics/blackfall.ts):
// uRays holds 1/r along it by direction (rows) and angle swept (columns), uSwept the whole angle till the sky.
// Frame of the picture: +z straight outwards, −z to the hole, the gas's axis in the y–z plane. Lengths in GM/c².
precision highp float;
precision highp sampler3D;
in vec2 vUv;
out vec4 outColor;

uniform mat3 uLook;
uniform vec2 uLens;
uniform vec2 uShift;
uniform vec2 uPx;
uniform sampler2D uRays;
uniform sampler2D uSwept;
uniform float uEdge;    // the shadow's edge, from straight outwards (rad)
uniform float uR;
uniform float uV;
uniform float uOpen;
uniform float uSeen;    // 1 → 0 at the very end

const float PI = 3.141592653589793;
const float DIRS = 512.0;
const float SWEEPS = 288.0;
const float MOST = 9.42477796;

vec3 eye() {
  vec2 p = (vUv * 2.0 - 1.0 + uShift) * uLens;
  return normalize(uLook * vec3(p, -1.0));
}
/** Row of a direction. */
float row(float a) {
  return a < uEdge ? DIRS * 0.5 * (1.0 - pow(max(1.0 - a / uEdge, 0.0), 0.25)) : DIRS * 0.5 * (1.0 + pow((a - uEdge) / (PI - uEdge), 0.25)) - 1.0;
}
/** Planck's law at three wavelengths against a 6000 K body's. */
const vec3 X = vec3(23587.0, 26160.0, 30942.0);
vec3 planck(float t) {
  vec3 x = X / clamp(t, 500.0, 4e6);
  return (exp(X / 6000.0) - 1.0) / max(exp(min(x, 60.0)) - 1.0, 1e-9);
}

/** Colour kept, its range of brightness drawn in as an eye's would be. */
vec3 soft(vec3 c, float p) {
  float l = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-7);
  return c / l * pow(l, p);
}

#if SKY
uniform sampler2D uMap;
uniform float uMapGain;
uniform mat3 uToSky;
uniform vec4 uHaze;     // light from all round: colour, and how much it gathers to one plane
uniform vec4 uSun;      // the companion: direction (this frame), cos of its radius
uniform vec3 uSunLook;  // temperature, brightness, radius (rad)
uniform sampler3D uN;

vec3 sky(vec3 d, float g) {
  vec3 c = vec3(0.0);
  vec3 s = uToSky * d;
  if (uMapGain > 0.0) {
    vec2 uv = vec2(atan(s.y, s.x) / (2.0 * PI) + 0.5, asin(clamp(s.z, -1.0, 1.0)) / PI + 0.5);
    c += textureLod(uMap, uv, 0.0).rgb * uMapGain;
  }
  c += uHaze.rgb * exp(-s.z * s.z * uHaze.w);
  // Starlight of some 4800 K, shifted as a whole.
  vec3 k = planck(4800.0 * g) / planck(4800.0);
  c *= soft(k, 0.6);
  if (uSunLook.y > 0.0) {
    float m = dot(d, uSun.xyz);
    float e = acos(clamp(m, -1.0, 1.0)) / uSunLook.z;
    if (e < 1.0) {
      float mu = sqrt(1.0 - e * e);
      // Darker to the rim, and faintly mottled.
      float n = texture(uN, d * 3.1).x * 0.6 + texture(uN, d * 9.7).y * 0.4;
      c = planck(uSunLook.x * g) / planck(uSunLook.x).g * uSunLook.y * (0.45 + 0.55 * mu) * (0.8 + 0.4 * n);
    } else c += planck(uSunLook.x * g) / planck(uSunLook.x).g * uSunLook.y * 0.02 * exp(-(e - 1.0) * 7.0);
  }
  return c;
}

/** The sky in a direction as seen, bent and shifted. */
vec3 look(vec3 d) {
  float a = acos(clamp(d.z, -1.0, 1.0));
  if (a >= uEdge) return vec3(0.0);
  float x = min(row(a), DIRS * 0.5 - 1.001);
  int i = int(x);
  float s0 = texelFetch(uSwept, ivec2(i, 0), 0).r;
  float s1 = texelFetch(uSwept, ivec2(i + 1, 0), 0).r;
  if (s1 > MOST) return vec3(0.0);
  float s = mix(s0, s1, x - float(i));
  vec2 f = d.xy / max(length(d.xy), 1e-6);
  return sky(vec3(sin(s) * f, cos(s)), 1.0 / (1.0 + uV * d.z));
}

void main() {
  vec3 d = eye();
  vec3 c = look(d);
  // Next to the edge the whole sky lies within a few pixels: more rays there.
  float px = 2.0 * uLens.y * uPx.y;
  float a = acos(clamp(d.z, -1.0, 1.0));
  if (abs(a - uEdge) < 60.0 * px + 0.02) {
    for (int i = 0; i < 7; i++) {
      float q = float(i) * 2.399 + 0.7;
      vec2 o = vec2(cos(q), sin(q)) * sqrt((float(i) + 0.7) / 7.0) * 0.72 * px;
      c += min(look(normalize(d + uLook * vec3(o, 0.0))), vec3(40.0));
    }
    c /= 8.0;
  }
  outColor = vec4(c * uOpen * uSeen, 1.0);
}
#else
uniform sampler3D uN;
uniform sampler3D uFil;
uniform float uLat;       // how high over the gas one falls (rad)
uniform vec4 uGas;        // inner and outer edge, half thickness over r, clumps
uniform vec4 uGlow;       // temperature drawn at its hottest, brightness, thickness to light, outer fade
uniform float uTime;
uniform float uGrain;     // another grain each frame: the eye sees their mean

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

float threads(float r, float ang, float z, float seed) {
  vec2 cs = vec2(cos(ang), sin(ang));
  vec3 q = vec3(cs.x * 0.2, r * 0.13 + z * 0.05, cs.y * 0.2) + seed;
  vec3 w = texture(uN, q * 1.7).xyz - 0.5;
  q += w * 0.05;
  float a = texture(uFil, q * vec3(1.0, 2.2, 1.0)).x;
  float b = texture(uFil, q.zyx * vec3(2.3, 6.0, 2.3) + 0.37).x;
  float c = texture(uFil, q * vec3(5.1, 17.0, 5.1) + 0.11).x;
  return smoothstep(0.24, 0.62, a) * 0.5 + smoothstep(0.24, 0.66, b) * 0.35 + smoothstep(0.25, 0.7, c) * 0.25;
}

/** 1/r of the ray seen in direction `a`, where it has swept `s`. */
float along(float a, float s) {
  float x = clamp(row(a), 0.0, DIRS - 1.001);
  // Sky and shadow are two families of rays: never mixed.
  x = a < uEdge ? min(x, DIRS * 0.5 - 1.001) : max(x, DIRS * 0.5);
  float y = s / MOST * (SWEEPS - 1.0);
  ivec2 p = ivec2(int(y), int(x));
  vec2 f = vec2(y, x) - vec2(p);
  vec2 lo = vec2(texelFetch(uRays, p, 0).r, texelFetch(uRays, p + ivec2(1, 0), 0).r);
  vec2 hi = vec2(texelFetch(uRays, p + ivec2(0, 1), 0).r, texelFetch(uRays, p + ivec2(1, 1), 0).r);
  vec2 m = mix(lo, hi, f.y);
  return mix(m.x, m.y, f.x);
}

/** The gas's light along the ray seen in `d`, and what it takes from the sky behind. */
vec4 gas(vec3 d, float jit) {
  float a = acos(clamp(d.z, -1.0, 1.0));
  vec3 n = vec3(0.0, cos(uLat), sin(uLat));
  vec3 e1 = vec3(1.0, 0.0, 0.0);
  vec3 e2 = cross(n, e1);
  vec3 f = vec3(d.xy / max(length(d.xy), 1e-6), 0.0);
  // Height of the ray over the gas's plane: amp·cos(swept − turn).
  float up = dot(f, n);
  float amp = length(vec2(n.z, up));
  float turn = atan(up, n.z);
  float energy = 1.0 + uV * d.z;
  float spin = -uR * dot(cross(vec3(0.0, 0.0, 1.0), d), n);
  vec3 col = vec3(0.0);
  float through = 1.0;
  if (energy > 0.0) {
    for (int k = 0; k < 3; k++) {
      int many = k == 0 ? 10 : k == 1 ? 3 : 1;
      for (int j = 0; j < many; j++) {
        // From the face the ray meets first to the other one.
        float z = many == 1 ? 0.0 : 2.2 * (1.0 - (float(j) + 0.5 + jit * 0.7) / float(many) * 2.0) * (k == 1 ? -1.0 : 1.0);
        float high = z * uGas.z;
        float c = acos(clamp(high / amp, -1.0, 1.0));
        float s = k == 0 ? turn + c : k == 1 ? turn + 2.0 * PI - c : turn + 2.0 * PI + c;
        if (s <= 0.0 || s >= MOST || abs(high) > amp) continue;
        float u = along(a, s);
        if (u < 1.0 / uGas.y || u > 1.0 / (uGas.x * 0.86)) continue;
        float r = 1.0 / u;
        vec3 p = f * sin(s) + vec3(0.0, 0.0, cos(s));
        float ang = atan(dot(p, e2), dot(p, e1));
        // Kepler's turning, wound up for a while in two copies that take turns.
        float om = pow(r, -1.5);
        float per = 170.0;
        float P = uTime / per;
        float f1 = fract(P);
        float f2 = fract(P + 0.5);
        float rs = r * 0.5;
        float t = clamp((r - uGas.x) / (uGas.y - uGas.x), 0.0, 1.0);
        float q = mix(threads(rs, ang - om * per * (f1 - 0.5), z, floor(P) * 0.381), threads(rs, ang - om * per * (f2 - 0.5), z, floor(P + 0.5) * 0.381 + 0.21), abs(f1 * 2.0 - 1.0));
        float rise = exp(-z * z * mix(2.2, 0.8, smoothstep(0.3, 0.9, q)));
        float dens = mix(1.0, 0.03 + 2.3 * q * q * q, uGas.w) * rise * smoothstep(uGas.x * 0.86, uGas.x * 1.1, r);
        // Outwards it thins, and tears into threads.
        float edge = smoothstep(uGlow.w, 1.0, t);
        dens *= smoothstep(edge * 1.1 - 0.12, edge * 1.1 + 0.3, q) * (1.0 - edge) * (1.0 - edge);
        if (dens < 0.002) continue;
        // Its own light at its own place, then the shift of its speed and of the fall.
        float hot = pow(r / uGas.x, -0.75) * pow(max(1.0 - 0.92 * sqrt(uGas.x * 0.86 / r), 0.02), 0.25) / 0.62;
        float g = sqrt(max(1.0 - 3.0 / r, 0.02)) / max(energy - om * spin, 0.02);
        vec3 light = planck(uGlow.x * hot * (0.82 + 0.4 * q) * g) / planck(uGlow.x).g;
        light = soft(light, 0.66);
        // Slant paths go through more of it.
        float slant = 1.0 / clamp(abs(amp * sin(s - turn)) + 0.22, 0.22, 1.0);
        float take = 1.0 - exp(-dens * uGlow.z * slant * (many == 1 ? 4.4 : 9.0 / float(many)));
        col += through * take * light * uGlow.y * (0.06 + 1.7 * q * q * q);
        through *= 1.0 - take;
        if (through < 0.01) break;
      }
      if (through < 0.01) break;
    }
  }
  return vec4(col, 1.0 - through);
}

void main() {
  vec3 d = eye();
  float jit = fract(ign(gl_FragCoord.xy) + uGrain) - 0.5;
  vec4 c = gas(d, jit);
  // Its images crowd at the shadow's edge, thinner than a pixel: more rays there.
  float px = 2.0 * uLens.y * uPx.y;
  if (abs(acos(clamp(d.z, -1.0, 1.0)) - uEdge) < 14.0 * px + 0.012) {
    for (int i = 0; i < 5; i++) {
      float q = float(i) * 2.399 + jit * 3.0;
      vec4 o = gas(normalize(d + uLook * vec3(vec2(cos(q), sin(q)) * sqrt((float(i) + 0.6) / 5.0) * 0.8 * px, 0.0)), fract(jit + float(i) * 0.618) - 0.5);
      c += vec4(min(o.rgb, vec3(12.0)), o.a);
    }
    c /= 6.0;
  }
  outColor = vec4(c.rgb * uOpen, c.a) * uSeen;
}
#endif
