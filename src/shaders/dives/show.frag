// The picture: the ground or the open sky behind what the air sends to the eye.
in vec2 vUv;
out vec4 fragColor;
uniform mat3 uLook;
uniform vec2 uLens;
uniform vec2 uShift;
uniform vec2 uPx;
uniform sampler2D uLight;
uniform sampler2D uThrough;
uniform vec3 uSpan;
uniform float uR;
uniform float uEye;
uniform vec3 uSun;
uniform float uWide;         // the Sun's half width (rad)
uniform vec3 uBeam;          // sunlight at the eye
uniform vec3 uFloorSun;      // light on the ground: straight, and from all round
uniform vec3 uFloorSky;
// KIND: 0 none, 1 Venus, 2 Titan, 3 the sea; compiled apart, each would wait for all otherwise.
uniform int uSeven;          // 7: a loop the compiler leaves a loop
uniform float uOpen;
uniform float uTime;
uniform vec2 uDrift;
const float PI = 3.141592653589793;
float fbm(vec2 p) { return grain(p).x * 0.5 + grain(TURN * p * 2.03 + 3.1).x * 0.25 + grain(p * 4.1 + 7.7).x * 0.14 + grain(TURN * p * 8.3 + 1.3).x * 0.11; }
vec2 at2(vec2 c) { return vec2(hash(c), hash(c + 57.0)); }
/** Nearest cells: distance to the edge between two, height of the own one, distance to its middle. */
vec4 cells(vec2 p) {
  vec2 i = floor(p), f = p - i;
  float a = 9.0, b = 9.0; vec2 own = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = g + 0.15 + 0.7 * at2(i + g) - f;
    float r = dot(o, o);
    if (r < a) { b = a; a = r; own = i + g; } else if (r < b) b = r;
  }
  return vec4(sqrt(b) - sqrt(a), hash(own + 11.0), sqrt(a), hash(own + 31.0));
}
float gully(vec2 p) {
  // Branching valleys: the folds of noise bent by noise.
  vec2 w = p + 0.55 * (vec2(fbm(p * 1.3), fbm(p * 1.3 + 40.0)) - 0.5);
  float a = abs(grain(w).x - 0.5) * 2.0, b = abs(grain(TURN * w * 2.7 + 9.0).x - 0.5) * 2.0;
  return min(a * 1.1, b * 1.6 + 0.12 * a);
}
#if KIND == 1 || KIND == 2
/** The ground's height (m) at a place (m from the point under the eye), as fine as a pixel there shows. */
float swell(vec2 p) {
  float far = smoothstep(120.0, 2600.0, length(p));
#if KIND == 1
  return (far > 0.0 ? far * 210.0 * (fbm(p / 2300.0 + 3.0) - 0.36) : 0.0) + 0.5 * (grain(p / 14.0).x - 0.5);
#else
  return (far > 0.0 ? far * 95.0 * smoothstep(0.10, 0.85, gully(p / 3300.0)) : 0.0) + 0.11 * (grain(p / 4.2).x - 0.5);
#endif
}
/** Stones and cracks on it (m), and the most they stand out. */
const float STONES = KIND == 1 ? 0.11 : 0.085;
float stones(vec2 p, float fine) {
  float h = 0.0;
#if KIND == 1
    if (fine < 0.25) {
      vec4 c = cells(p / 1.15 + 0.35 * (vec2(grain(p / 0.9).x, grain(p / 0.9 + 9.0).x) - 0.5));
      float plate = smoothstep(0.01, 0.075, c.x);
      h += 0.055 * c.y * plate - 0.05 * (1.0 - plate) + 0.012 * grain(p * 7.0).x + 0.004 * grain(p * 31.0).x;
      vec4 s = cells(p * 4.6 + 20.0);
      h += (s.w > 0.72 ? 1.0 : 0.0) * 0.035 * smoothstep(0.42, 0.1, s.z) * smoothstep(0.02, 0.1, s.x);
    }
    return h;
#else
  if (fine < 0.05) {
    // Rounded cobbles of water ice, on sand.
    vec4 c = cells(p / 0.19);
    float r = 0.18 + 0.30 * c.w * c.w;
    if (c.y > 0.45) h += 0.125 * sqrt(max(0.0, r * r - c.z * c.z)) * smoothstep(0.0, 0.05, c.x);
    vec4 e = cells(p / 0.066 + 8.0);
    float q = 0.14 + 0.22 * e.w;
    if (e.y > 0.55) h += 0.05 * sqrt(max(0.0, q * q - e.z * e.z)) * smoothstep(0.0, 0.05, e.x);
    h += 0.004 * grain(p * 34.0).x;
  }
  return h;
#endif
}
float relief(vec2 p, float fine) { return swell(p) + stones(p, fine); }
#endif
#if KIND > 0
vec3 floor_(vec3 d, float way) {
  float eye = (uEye - uSpan.z) * 1000.0;
  vec3 E = uFloorSky;
#if KIND == 3
  {
    // The sea: small waves nearby, their mean slope far away.
    vec2 p = d.xz * way * 1000.0 + uDrift * 1000.0;
    float px = way * 1000.0 * uLens.y * uPx.y * 2.0;
    vec2 g = vec2(0.0);
    float len = 90.0, amp = 0.075;
    vec2 q = p;
    for (int i = 0; i < 11; i++) {
      vec3 w = grain(q / len + vec2(uTime * 0.9 / sqrt(len), 0.0));
      g += amp * w.yz * smoothstep(len, len * 0.2, px / sqrt(max(-d.y, 0.02)));
      q = TURN * q + 13.0; len *= 0.47; amp *= 0.93;
    }
    vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
    float f = 0.02 + 0.98 * pow(1.0 - clamp(dot(-d, n), 0.0, 1.0), 5.0);
    vec3 r = reflect(d, n); r.y = abs(r.y);
    float rough = 0.045 + 0.05 * smoothstep(0.5, 60.0, px);
    vec3 h = normalize(uSun - d);
    float tilt = (1.0 - h.y * h.y) / max(h.y * h.y, 1e-3);
    float lit = exp(-tilt / rough) / (4.0 * PI * rough * max(-d.y, 0.06));
    return E / PI * (f * mix(1.0, 0.45, r.y)) + (1.0 - f) * vec3(0.004, 0.022, 0.045) * (uFloorSky + uFloorSun * uSun.y) + f * uFloorSun * lit;
  }
#else
  float t = way * 1000.0;
  float tall = KIND == 1 ? 150.0 : 95.0;
  vec2 o = uDrift * 1000.0;
  if (eye < 6000.0 && eye > 0.0) {
    // Stepped along until the ray dips under the ground.
    float a = eye > tall ? (eye - tall) / max(-d.y, 1e-4) : 0.0, last = a, gap = 1.0;
    float reach = d.y < 0.0 ? min(eye / -d.y * 1.6 + 60.0, 60000.0) : 30000.0;
    bool hit = false;
    for (int i = 0; i < 90; i++) {
      vec2 p = d.xz * a;
      gap = eye + d.y * a - swell(p);
      // The stones count only once the ray is down among them.
      gap -= gap > 2.0 * STONES ? STONES : stones(p, a * uLens.y * uPx.y * 2.0);
      if (gap < 0.0004 * a + 0.0005) { hit = true; break; }
      last = a;
      a += max(gap * 0.5, 0.0015 * a + 0.002);
      if (a > reach) break;
    }
    if (!hit && d.y >= -1e-4) return vec3(-1.0);
    if (hit) t = a;
  }
  vec2 p = d.xz * t;
  float px = max(t * uLens.y * uPx.y * 2.0, 0.0012);
  float e = px * 1.2;
  // Hollows see less of the sky.
  float wide = max(e * 5.0, px < 0.03 ? 0.05 : 0.0);
  float hs[7];
  for (int i = 0; i < uSeven; i++) {
    vec2 at = i == 0 ? vec2(0.0) : i == 1 ? vec2(e, 0.0) : i == 2 ? vec2(0.0, e) : i == 3 ? vec2(wide, 0.0) : i == 4 ? vec2(-wide, 0.0) : i == 5 ? vec2(0.0, wide) : vec2(0.0, -wide);
    hs[i] = relief(p + at, px);
  }
  float h0 = hs[0], hx = hs[1], hz = hs[2];
  vec3 n = normalize(vec3(h0 - hx, e, h0 - hz));
  vec3 alb;
#if KIND == 1
  {
    float big = fbm(p / 5200.0 + 1.7), mid = fbm(p / 330.0);
    alb = mix(vec3(0.045, 0.041, 0.038), vec3(0.27, 0.245, 0.22), smoothstep(0.32, 0.62, 0.5 * big + 0.5 * mid));
    // From some hundred metres up: slabs in fields, with dark soil between them.
    if (px < 6.0) {
      vec4 c = cells(p / 38.0 + 0.5 * (vec2(grain(p / 21.0).x, grain(p / 21.0 + 9.0).x) - 0.5));
      alb *= mix(1.0, (0.55 + 0.75 * c.w) * mix(0.4, 1.0, smoothstep(0.01, 0.12, c.x)), smoothstep(6.0, 1.0, px) * smoothstep(0.02, 0.2, px));
    }
    if (px < 0.25) {
      vec4 c = cells(p / 1.15 + 0.35 * (vec2(grain(p / 0.9).x, grain(p / 0.9 + 9.0).x) - 0.5));
      float plate = smoothstep(0.01, 0.075, c.x), near = smoothstep(0.25, 0.05, px);
      alb *= mix(1.0, (0.72 + 0.5 * c.w) * mix(0.55, 1.0, plate) * (0.8 + 0.4 * grain(p * 19.0).x), near);
    }
  }
#else
  {
    float far = smoothstep(120.0, 2600.0, length(p));
    float hills = smoothstep(0.16, 0.42, gully(p / 3300.0)) * far;
    alb = mix(vec3(0.085, 0.066, 0.048), vec3(0.36, 0.30, 0.22), hills * (0.7 + 0.5 * fbm(p / 700.0)));
    // Patches of damp and of drier sand, with fewer and more stones.
    if (px < 8.0) alb *= mix(1.0, 0.45 + 1.1 * fbm(p / 46.0), 0.8 * smoothstep(8.0, 1.0, px) * (1.0 - hills));
    if (px < 0.05) {
      float rock = smoothstep(0.012, 0.03, h0 - 0.11 * (grain(p / 4.2).x - 0.5));
      alb *= mix(1.0, mix(0.72 + 0.4 * grain(p * 60.0).x, 1.65 + 0.4 * hash(floor(p / 0.19)), rock), smoothstep(0.05, 0.015, px));
    }
  }
#endif
  float hollow = 0.25 * (hs[3] + hs[4] + hs[5] + hs[6]) - h0;
  float open = clamp(1.0 - 1.6 * hollow / wide, 0.25, 1.15);
  float side = 0.5 + 0.5 * n.y + 0.28 * dot(n.xz, normalize(uSun.xz));
  return alb / PI * (uFloorSky * side * open + uFloorSun * max(dot(n, uSun), 0.0));
#endif
}
#endif
vec3 held(vec3 c) {
  float l = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-9);
  float k = l < 0.4 ? l : 0.4 + 0.36 * log(1.0 + (l - 0.4) / 0.36);
  c *= k / l;
  // What is brighter than white pales, but keeps some of its colour: through Titan's haze the Sun is golden, not grey.
  float m = max(c.r, max(c.g, c.b));
  return m > 1.0 ? mix(c / m, pow(c / m, vec3(0.45)), 1.0 - exp(-(m - 1.0) * (m - 1.0) * 0.5)) : c;
}
void main() {
  vec3 d = normalize(uLook * vec3((vUv * 2.0 - 1.0 + uShift) * uLens, -1.0));
  vec3 L = textureLod(uLight, vUv, 0.0).rgb, T = textureLod(uThrough, vUv, 0.0).rgb;
  float r0 = uR + uEye, b = r0 * d.y, low = uR + uSpan.z;
  float q = b * b - (r0 * r0 - low * low);
  vec3 behind = vec3(-1.0);
  float hill = KIND == 1 || KIND == 2 ? 0.12 : 0.0;
#if KIND > 0
  if (max(T.r, T.g) > 0.0) {
    if (d.y < 0.0 && q > 0.0) behind = floor_(d, (r0 * r0 - low * low) / (-b + sqrt(q)));
    else if (d.y < hill && uEye - uSpan.z < 0.3) behind = floor_(d, 40.0);
  }
#endif
  if (behind.r < 0.0) {
    float a = acos(clamp(dot(d, uSun), -1.0, 1.0)), w = max(uWide, length(dFdx(d)) * 1.2);
    float in_ = 1.0 - smoothstep(0.85, 1.0, a / w);
    float limb = 0.4 + 0.6 * sqrt(max(0.0, 1.0 - a * a / w / w));
    behind = vec3(in_ * limb * 1.25 / (PI * w * w) + 0.9 * exp(-a * 95.0) + 0.035 * exp(-a * 17.0));
  }
  vec3 c = held((L + T * behind) * uOpen);
  c += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) / 255.0;
  fragColor = vec4(c, 1.0);
}
