// The Milky Way as a volume, ray-marched at reduced resolution and accumulated over frames
// (DiscVolume.ts). Units kpc; x and y along the face-on picture (right, up), z to the north pole,
// origin at the centre. The picture gives where stars, gas and dust are; their thickness, the
// threads and the depth between them are modelled. The arms stand still here (the view turns with
// them); clouds and dust stream through them (discWave.ts, prepended). Output: light, and what is left of the light
// from behind (alpha).

precision highp float;
precision highp sampler3D;

uniform sampler2D uImg;
uniform sampler3D uN;
uniform sampler3D uFil;
uniform float uWidth;      // picture width (kpc)
uniform float uLod;        // its mip level relative to a 4096 px picture
uniform vec3 uCam;
uniform vec3 uRight;       // view plane at distance 1
uniform vec3 uUp;
uniform vec3 uFwd;
uniform vec2 uJitter;      // sub-pixel shift (NDC)
uniform float uPix;        // angle of one pixel here (rad)
uniform float uFrame;
uniform int uSteps;
uniform vec3 uStruct;      // Fermi bubbles, Smith Cloud, Sagittarius stream: strength
// Accumulation.
uniform sampler2D uHist;
uniform float uKeep;       // share of the history (0: none)
uniform vec3 uPrevCam;
uniform vec3 uPrevRight;   // rows that give the previous frame's NDC
uniform vec3 uPrevUp;
uniform vec3 uPrevFwd;

varying vec2 vNdc;

const float RIM = 21.0;

vec3 im(vec2 p, float l) { return textureLod(uImg, p / uWidth + 0.5, max(l + uLod, 0.0)).rgb; }
float lu(vec3 c) { return dot(c, vec3(0.3, 0.5, 0.2)); }
const mat3 TURN = mat3(0.737, 0.328, 0.591, -0.591, 0.737, 0.328, -0.328, -0.591, 0.737);
const mat3 TURN2 = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);
float fil(vec3 p, float lod) { return textureLod(uFil, TURN * p * 0.123, max(lod, 0.0)).x * 1.15; }
float fil2(vec3 p, float lod) { return textureLod(uFil, TURN2 * p * 0.123 + 0.31, max(lod, 0.0)).x * 1.15; }

// Interleaved gradient noise, moved every frame.
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p + 5.588238 * mod(uFrame, 64.0), vec2(0.06711056, 0.00583715)))); }

float grain(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031 + mod(uFrame, 64.0) * 0.0137); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

// Fermi bubbles: thin walls of glowing gas, warmer near the centre.
vec3 bubbles(vec3 p) {
  float z = abs(p.z) / 8.3;
  if (z >= 1.0) return vec3(0.0);
  float w = 3.25 * pow(max(sin(3.1416 * pow(z, 0.82)), 0.0), 0.62) + 0.12;
  float r0 = length(p.xy) / w;
  if (r0 > 1.3) return vec3(0.0);
  vec3 q = vec3(p.xy, p.z * 0.42);
  float n = fil(q * 1.1, 0.0);
  float n2 = fil2(q.yzx * 2.6 + 5.0, 0.0);
  float r = r0 * (1.0 + 0.1 * (n - 0.6));
  float wall = exp(-pow((r - 0.93) / 0.055, 2.0));
  float b = (wall * (0.25 + 1.5 * n * n) + 0.1 * smoothstep(1.0, 0.6, r) * n2 * 1.3) * smoothstep(1.0, 0.75, z) * mix(1.6, 0.8, z);
  return mix(vec3(0.95, 0.62, 0.72), vec3(0.5, 0.5, 1.0), smoothstep(0.0, 0.5, z)) * b * 0.05;
}

vec3 smith(vec3 p) {
  vec3 d = p - vec3(-7.6, 1.2, -2.79);
  if (dot(d, d) > 9.0) return vec3(0.0);
  vec3 ax = normalize(vec3(0.55, 0.6, 0.58));
  float l = dot(d, ax);
  vec3 e = d - ax * l;
  float w = 0.22 + 0.16 * smoothstep(0.6, -1.6, l);
  float n = fil(p * 3.0, 0.0);
  return vec3(0.5, 0.8, 1.0) * exp(-dot(e, e) / (w * w)) * smoothstep(-2.2, 0.4, l) * smoothstep(0.9, 0.5, l) * n * n * 0.5;
}

const vec3 SGR_N = vec3(0.9716, 0.0678, -0.2334);
vec3 stream(vec3 p) {
  float h = dot(p, SGR_N);
  if (abs(h) > 3.2) return vec3(0.0);
  vec3 s = vec3(-2.51, 17.4, -6.45);
  vec3 u = normalize(s - SGR_N * dot(s, SGR_N));
  vec3 v = cross(SGR_N, u);
  vec2 k = vec2(dot(p, u), dot(p, v));
  float ph = atan(k.y, k.x);
  float R = length(k);
  float r0 = 18.7 * (1.0 + 0.9 * (0.5 - 0.5 * cos(ph)) + 0.11 * abs(ph));
  float t = (R - r0) / 1.1;
  if (abs(t) > 3.0) return vec3(0.0);
  return vec3(1.0, 0.8, 0.52) * exp(-t * t - h * h / 1.6) * pow(fil(vec3(p.xy * 1.6, p.z * 0.5), 0.0), 3.0) * 0.022 * (1.0 - 0.45 * abs(ph) / 3.14);
}

// Nearest and farthest crossing of a sphere round the centre; y < x when missed.
vec2 ball(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - r * r;
  float h = b * b - c;
  if (h < 0.0) return vec2(1.0, 0.0);
  h = sqrt(h);
  return vec2(max(-b - h, 0.0), -b + h);
}

void main() {
  vec2 q = vNdc + uJitter;
  vec3 rd = normalize(uFwd + uRight * q.x + uUp * q.y);
  vec3 ro = uCam;
  vec3 col = vec3(0.0);
  vec3 T = vec3(1.0);
  float j = ign(gl_FragCoord.xy);

  // The slab of the disc (the warp lifts its outer part), inside the ball that holds the picture.
  float slope = abs(rd.z) < 1e-5 ? 1e-5 : rd.z;
  float ta = (5.0 - ro.z) / slope;
  float tb = (-5.0 - ro.z) / slope;
  vec2 b = ball(ro, rd, RIM + 1.0);
  float tn = max(min(ta, tb), b.x);
  float tf = min(max(ta, tb), b.y);
  float tmid = -ro.z / slope;

  // History: where the disc under this pixel was in the last frame.
  float keep = 0.0;
  vec2 h = vec2(0.0);
  if (uKeep > 0.0) {
    float td = tf > tn ? clamp(tmid, tn, tf) : max(-dot(ro, rd), 1.0);
    vec3 r = normalize(uFwd + uRight * vNdc.x + uUp * vNdc.y);
    vec3 v = ro + r * td - uPrevCam;
    float z = dot(v, uPrevFwd);
    h = vec2(dot(v, uPrevRight), dot(v, uPrevUp)) / max(z, 1e-4);
    // Its border must not show as a frame in the picture, and what has slid far across the screen
    // (the camera going through the disc) is no longer what is seen here.
    float rim = 1.0 - smoothstep(0.72, 1.0, max(abs(h.x), abs(h.y)));
    float slid = 1.0 - smoothstep(0.05, 0.3, distance(h, vNdc));
    if (z > 0.0) keep = uKeep * rim * slid;
  }
  // On its own the ordered noise would show as a weave: plain grain there.
  if (keep < 0.45 && uKeep > 0.0) j = mix(grain(gl_FragCoord.xy), j, step(grain(gl_FragCoord.yx + 7.0), keep / 0.45));
  if (tf > tn) {
    float tm = clamp(tmid, tn, tf);
    float prev = tn;
    float n0 = float(uSteps);
    for (int i = 0; i < 256; i++) {
      if (i >= uSteps) break;
      // Steps gather round the mid-plane, where everything thin is.
      float x = (float(i) + j) / n0 * 2.0 - 1.0;
      float y = sign(x) * pow(abs(x), 2.3);
      float t = y < 0.0 ? tm + (tm - tn) * y : tm + (tf - tm) * y;
      float dt = max(t - prev, 0.0);
      prev = t;
      vec3 p = ro + rd * t;
      float R = length(p.xy);
      if (R > RIM) continue;
      p.z -= wave(p.xy, R);
      float az = abs(p.z);
      float c0 = exp(-R * R / 7.0);
      float hz = 0.24 + 0.42 * c0;
      float fade = smoothstep(20.5, 11.0, R);
      float px = max(t * uPix, dt * 0.12);
      vec3 lo = im(p.xy, 6.0);
      float Ll = lu(lo);
      vec3 old = mix(vec3(0.5, 0.64, 1.0), vec3(1.0, 0.76, 0.48), smoothstep(9.0, 1.5, R));
      float eo = Ll * 1.05 * exp(-az / hz) / hz * 0.26 * fade * (1.0 + 2.2 * c0);
      vec3 em = old * eo;
      vec3 kap = vec3(0.0);
      // Gas, young stars and dust only live near the mid-plane.
      if (az < 0.85) {
        float lodp = log2(max(px / (uWidth / 4096.0), 1.0));
        float ln = log2(max(px * 64.0 * 0.26, 0.02));
        // Clouds drawn along by the rotation: one of the two generations, picked by its share (the
        // accumulation blends them).
        float gen = fract(j * 7.31 + float(i) * 0.618034) < flowWeight(0.0) ? 0.0 : 0.5;
        vec3 f = vec3(cw(p.xy, -flowAngle(R, gen)), p.z) + flowCycle(gen) * vec3(3.7, 5.3, 1.9);
        vec3 w1 = textureLod(uN, (f + f.yzx * 0.37) * 0.43, max(ln, 0.0)).xyz - 0.5;
        vec3 w2 = textureLod(uN, f * 1.9 + 0.3, max(ln + 1.8, 0.0)).xyz - 0.5;
        vec2 pw = p.xy + w1.xy * 0.5 + w2.xy * 0.22;
        vec3 hi = im(pw, max(0.8, lodp));
        float Lm = lu(im(pw, max(2.6, lodp)));
        float Lh = lu(hi);
        float n = fil(f * 2.1, ln + 1.0);
        float n2 = fil2(f.yxz * 5.3 + 11.0, ln + 2.3);
        float arm = max(Lm - Ll * 0.86, 0.0);
        float hy = 0.05 + 0.03 * n;
        float zz = p.z + w1.z * 0.22 + w2.z * 0.08;
        float g = exp(-zz * zz / (2.0 * hy * hy)) / hy;
        em += vec3(0.5, 0.72, 1.0) * arm * g * 0.8 * (0.08 + 2.3 * n * n * n + 1.9 * n2 * n2 * n) * fade * (1.0 - c0);
        float hii = max(hi.r - max(hi.g, hi.b) * 1.02, 0.0);
        em += vec3(1.0, 0.24, 0.36) * hii * g * 0.75 * (0.15 + 3.2 * n2 * n2 * n);
        // Dust: the picture's dark lanes, and wisps along the arms.
        float dk = max(Lm * 1.02 - Lh, 0.0) / (Lm + 0.02);
        float hd = 0.05 + 0.035 * n;
        float zd = p.z + w1.z * 0.3 + w2.z * 0.1;
        float gd = exp(-zd * zd / (2.0 * hd * hd)) / hd;
        float lane = smoothstep(0.0, 0.16, arm / (Ll + 0.03));
        float wisp = smoothstep(0.55, 1.05, n + 0.3 * n2 - 0.05) * 1.6;
        float k = (dk * 2.2 * (0.35 + 1.5 * n) + (0.16 + 0.95 * lane) * wisp * 0.95 + 0.035) * gd * fade * smoothstep(0.5, 2.6, R) * 0.62;
        kap = vec3(0.62, 1.0, 1.42) * k;
        em += vec3(0.5, 0.36, 0.28) * k * 0.02 * Ll;
      }
      vec3 a = exp(-kap * dt);
      col += T * em * dt * (1.0 - 0.5 * (1.0 - a));
      T *= a;
      if (max(T.r, T.b) < 0.01) break;
    }
  }

  // The structures above and below, in front of the disc and dimmed by it behind.
  if (uStruct.x > 0.002) {
    vec2 s = ball(ro, rd, 8.6);
    float dt = (s.y - s.x) / 26.0;
    if (dt > 0.0) for (int i = 0; i < 26; i++) {
      float t = s.x + (float(i) + j) * dt;
      col += bubbles(ro + rd * t) * dt * uStruct.x * (tmid > 0.0 && t > tmid ? T : vec3(1.0));
    }
  }
  if (uStruct.y > 0.002) {
    vec3 c = vec3(-7.6, 1.2, -2.79);
    vec2 s = ball(ro - c, rd, 2.6);
    float dt = (s.y - s.x) / 12.0;
    if (dt > 0.0) for (int i = 0; i < 12; i++) {
      float t = s.x + (float(i) + j) * dt;
      col += smith(ro + rd * t) * dt * uStruct.y * (tmid > 0.0 && t > tmid ? T : vec3(1.0));
    }
  }
  if (uStruct.z > 0.002) {
    // Only the slab of its orbital plane.
    float sn = dot(rd, SGR_N);
    sn = abs(sn) < 1e-4 ? 1e-4 : sn;
    float h = dot(ro, SGR_N);
    float t0 = (3.2 - h) / sn;
    float t1 = (-3.2 - h) / sn;
    vec2 s = ball(ro, rd, 48.0);
    s = vec2(max(s.x, min(t0, t1)), min(s.y, max(t0, t1)));
    float dt = (s.y - s.x) / 32.0;
    if (dt > 0.0) for (int i = 0; i < 32; i++) {
      float t = s.x + (float(i) + j) * dt;
      vec3 p = ro + rd * t;
      // It does not turn with the disc.
      p.xy = cw(p.xy, uTurn);
      col += stream(p) * dt * uStruct.z * (tmid > 0.0 && t > tmid ? T : vec3(1.0));
    }
  }

  vec4 cur = vec4(col, dot(T, vec3(0.34, 0.4, 0.26)));
  if (any(isnan(cur)) || any(isinf(cur))) cur = vec4(0.0, 0.0, 0.0, 1.0);

  if (keep > 0.0) cur = mix(cur, texture2D(uHist, h * 0.5 + 0.5), keep);
  gl_FragColor = cur;
}
