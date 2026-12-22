// Gas and dust drawn as a solid body: ray-marched in the structure's own frame (GasBody.ts). MODEL:
// 1 bubble wall, 2 chain of star-forming clouds, 3 ring, 4 braided stream, 5 stretched dwarf galaxy,
// 6 arched filaments, 7 dust lit by stars, 8 pulsar wind. Writes light over what is behind it, dimmed
// by its dust. gasnoise.glsl is prepended.

#include <common>
#include <logdepthbuf_pars_fragment>

uniform vec3 uCamObj;
uniform vec3 uHalf;
uniform float uSteps;
uniform float uGain;
uniform float uFade;
#ifdef POINTS
uniform vec4 uP[POINTS];   // spine of a chain or stream; stars (w: their light)
#endif
uniform vec3 uAxis;

varying vec3 vObj;

#if MODEL == 2 || MODEL == 4
// Nearest point of the spine and its direction there; x: distance, y: 0..1 along it.
vec2 spine(vec3 p, out vec3 at, out vec3 dir) {
  float b = 1e9;
  float s = 0.0;
  at = vec3(0.0);
  dir = vec3(1.0, 0.0, 0.0);
  for (int i = 0; i < POINTS - 1; i++) {
    vec3 a = uP[i].xyz;
    vec3 e = uP[i + 1].xyz - a;
    float t = clamp(dot(p - a, e) / dot(e, e), 0.0, 1.0);
    vec3 q = a + e * t;
    vec3 o = p - q;
    float d = dot(o, o);
    if (d < b) { b = d; s = (float(i) + t) / float(POINTS - 1); at = q; dir = e; }
  }
  // Past either end the distance to the end itself counts.
  dir = normalize(dir) * step(0.001, s) * step(s, 0.999);
  return vec2(sqrt(b), s);
}
#endif

// Light and dust at p. Returns how far round p there is surely nothing (0: something, or unknown).
float field(vec3 p, float l, out vec3 em, out vec3 ab) {
  em = vec3(0.0);
  ab = vec3(0.0);
#if MODEL == 1
  float r0 = length(p * vec3(1.0, 1.0, 0.72));
  float gap = max(r0 - 1.75, 0.35 - r0);
  if (gap > 0.0) return gap;
  vec3 q = p + N(p * 0.31 + 0.2, l) * 0.5 + N(p * 0.8, l) * 0.22;
  float r = length(q * vec3(1.0, 1.0, 0.72));
  float th = atan(q.y, q.x);
  float R = 1.0 + 0.05 * sin(3.0 * th + 1.3) + 0.07 * cos(2.0 * th);
  float s = r / R - 1.0;
  // Open above and below: the chimneys.
  float cap = 1.0 - smoothstep(0.72, 1.05, abs(q.z) / 1.4 / R);
  if (s * s > 0.07 || cap <= 0.0) return 0.0;
  float f2 = F2(p * 5.0 + 3.0, l);
  float f3 = F(p.zxy * 11.0, l);
  float n = smoothstep(0.35, 1.0, F(p * 2.1, l) * 0.6 + f2 * 0.4 + f3 * 0.25);
  float wall = exp(-s * s / 0.0022) * cap;
  em = vec3(0.45, 0.78, 1.0) * wall * (0.16 + 1.6 * n * n) * 0.75 + vec3(1.0, 0.55, 0.35) * exp(-s * s / 0.02) * cap * smoothstep(0.7, 1.02, f2) * f3 * 0.7;
  ab = vec3(wall * 0.05);
#elif MODEL == 2
  vec3 at;
  vec3 dir;
  vec2 d = spine(p, at, dir);
  if (d.x > 0.42) return d.x - 0.4;
  vec3 w = N(p * 1.1, l);
  vec3 o = p + w * vec3(0.2, 0.2, 0.12) + N(p * 3.0, l) * 0.07 - at;
  d.x = length(o - dir * dot(o, dir));
  float rad = 0.085 + 0.025 * sin(d.y * 31.0) * sin(d.y * 13.0 + 1.0);
  float g = exp(-d.x * d.x / (rad * rad)) * smoothstep(0.0, 0.04, d.y) * smoothstep(1.0, 0.96, d.y);
  if (g < 0.003) return 0.0;
  float f = F(p * 5.0, l);
  float f2 = F2(p * 12.0, l);
  float n = smoothstep(0.4, 1.0, f * 0.5 + f2 * 0.45 + F(p.yzx * 27.0, l) * 0.25);
  float knot = smoothstep(0.62, 0.95, f + 0.2 * w.x);
  em = (vec3(0.32, 0.5, 1.0) * 1.5 + vec3(1.0, 0.2, 0.32) * knot * 3.4) * n * n * g * 2.6;
  ab = vec3(0.7, 1.0, 1.4) * g * smoothstep(0.5, 1.0, f2 * 0.6 + f * 0.5) * 10.0;
#elif MODEL == 3
  float d = length(p.xy * vec2(1.0, 1.4)) - 1.0;
  float gap = max(abs(p.z) - 0.19, (-0.45 - d) * 0.7);
  if (gap > 0.0) return gap;
  float n = smoothstep(0.45, 1.0, F(p * 3.0, l) * 0.55 + F2(p * 8.0, l) * 0.4 + F(p.zxy * 17.0, l) * 0.25);
  em = vec3(0.4, 0.56, 1.0) * exp(-d * d / 0.03 - p.z * p.z / 0.006) * n * 0.8;
#elif MODEL == 4
  vec3 at;
  vec3 dir;
  vec2 d = spine(p, at, dir);
  if (d.x > 0.42) return d.x - 0.4;
  vec3 o = p + N(p * 0.9, l) * 0.16 + N(p * 2.6, l) * 0.06 - at;
  o -= dir * dot(o, dir);
  float s = d.y;
  // Two strands wound round each other, breaking up into clouds towards the tail.
  float a = s * 17.0;
  vec3 A = vec3(cos(a), sin(a), 0.4) * 0.045;
  float rad = 0.05 * (1.0 + s * 0.9);
  vec3 u = o - A;
  vec3 v = o + A;
  float g = (exp(-dot(u, u) / (rad * rad)) + 0.8 * exp(-dot(v, v) / (rad * rad))) * (1.0 - 0.75 * s) * smoothstep(1.0, 0.85, s);
  if (g < 0.003) return 0.0;
  float f = F(p * 4.0, l);
  float n = smoothstep(0.4, 1.0, f * 0.5 + F2(p * 10.0, l) * 0.42 + F(p.yzx * 22.0, l) * 0.28);
  g *= mix(1.0, smoothstep(0.5, 0.85, f) * 1.6, smoothstep(0.35, 0.9, s));
  em = mix(vec3(0.4, 0.85, 0.95), vec3(0.35, 0.5, 1.0), s) * g * (0.04 + 3.0 * n * n * n) * 1.5;
#elif MODEL == 5
  // Bent into an S by the Milky Way's tide.
  float x = p.x;
  float y = p.y - 0.09 * x * abs(x) * (1.0 - 0.05 * abs(x));
  float wd = 0.26 + 0.07 * abs(x);
  float g = exp(-length(vec3(x / 1.7, p.y, p.z)) * 4.0) * 1.7 + 0.42 * exp(-(y * y + p.z * p.z) / (wd * wd)) * exp(-abs(x) * 0.32);
  g *= smoothstep(5.5, 4.0, abs(x));
  em = mix(vec3(1.0, 0.76, 0.5), vec3(1.0, 0.88, 0.74), clamp(g, 0.0, 1.0)) * g * (0.8 + 0.5 * F2(p * 2.0, l)) * 0.36;
#elif MODEL == 6
  float f = F(p * 1.6 + uAxis * 9.0, l);
  float n = smoothstep(0.4, 1.0, f * 0.5 + F2(p * 4.5 + uAxis * 9.0, l) * 0.42 + F(p.zxy * 10.0, l) * 0.28);
  float fo = exp(-dot(p, p) * 0.35) * smoothstep(0.12, 0.7, length(p));
  // uAxis: a shift of the noise, so no two clouds are alike.
  vec3 w = N(p * 0.35 + uAxis, l);
  vec3 q = p + w * 0.5 + N(p * 0.9 + uAxis, l) * 0.16;
  // Arcs round a centre beside the cluster, which sits in the gap between two; none closes on itself.
  float r = length(q.yz + vec2(1.7, 0.45));
  float k = pow(0.5 - 0.5 * cos((r - 1.76) * 7.0 + w.z * 5.0), 16.0) * smoothstep(0.75, 1.15, r) * exp(-q.x * q.x * 5.0) * smoothstep(2.3, 0.8, abs(q.z));
  em = (vec3(1.0, 0.36, 0.2) * k * (0.1 + 3.4 * n * n) * 3.2 + vec3(1.0, 0.42, 0.3) * n * n * n * 0.16) * fo * 0.62;
  ab = vec3(0.7, 1.0, 1.4) * smoothstep(0.62, 1.0, f) * fo * 1.2;
#elif MODEL == 7
  float L = 0.0;
  for (int i = 0; i < POINTS; i++) {
    vec3 d = p - uP[i].xyz;
    float d2 = dot(d, d);
    L += uP[i].w / (0.06 + d2 * 3.2) * exp(-sqrt(d2) * 0.9);
  }
  // Fine parallel streaks, as in the photographs.
  const vec3 u = vec3(0.788, 0.578, 0.21);
  const vec3 v = vec3(0.591, -0.806, 0.0);
  const vec3 z = vec3(0.169, 0.124, -0.977);
  vec3 q = vec3(dot(p, u) * 0.5, dot(p, v), dot(p, z)) + N(p * 0.35, l) * 0.5;
  float n = smoothstep(0.35, 1.0, F(q * vec3(0.7, 5.0, 3.5), l) * 0.55 + F2(q * vec3(1.6, 11.0, 8.0), l) * 0.5);
  em = vec3(0.3, 0.5, 1.0) * L * (0.05 + 1.9 * n * n) * (0.3 + F(p * 1.1, l)) * 0.42;
#elif MODEL == 8
  float h = dot(p, uAxis);
  vec3 q = p - uAxis * h;
  float r = length(q);
  vec3 a = normalize(abs(uAxis.x) < 0.9 ? cross(uAxis, vec3(1.0, 0.0, 0.0)) : cross(uAxis, vec3(0.0, 1.0, 0.0)));
  vec3 b = cross(uAxis, a);
  vec3 w = N(p * 1.1, l);
  float n = 0.35 + 1.5 * F(p * 4.0, l) * F2(p * 10.0, l);
  // The side turned to us is brighter: the wind runs at half the speed of light.
  float dop = 1.0 + 0.45 * cos(atan(dot(q, b), dot(q, a)) - 0.6);
  float r1 = r - 0.5 + w.x * 0.05;
  float r2 = r - 0.92 + w.y * 0.08;
  float h2 = h + w.z * 0.05;
  float t = exp(-(r1 * r1 / 0.0035 + h * h / 0.004)) + 0.6 * exp(-(r2 * r2 / 0.011 + h2 * h2 / 0.009)) + 0.22 * exp(-r * r * 2.6 - h * h * 30.0);
  vec3 j = p - a * sin(h * 3.0) * 0.07 * abs(h) - b * w.x * 0.12;
  float jr = length(j - uAxis * dot(j, uAxis));
  float jw = 0.03 + 0.035 * abs(h);
  float jet = exp(-jr * jr / (jw * jw)) * exp(-abs(h) * 0.8) * smoothstep(2.2, 1.5, abs(h));
  em = mix(vec3(0.45, 0.42, 1.0), vec3(0.75, 0.85, 1.0), clamp(t, 0.0, 1.0)) * t * n * dop * 3.2 + vec3(0.55, 0.6, 1.0) * jet * n * 4.0;
#endif
  return 0.0;
}

void main() {
  #include <logdepthbuf_fragment>
  vec3 rd = normalize(vObj - uCamObj);
  vec3 iv = 1.0 / rd;
  vec3 a = (-uHalf - uCamObj) * iv;
  vec3 b = (uHalf - uCamObj) * iv;
  vec3 mn = min(a, b);
  vec3 mx = max(a, b);
  float tn = max(max(mn.x, mn.y), max(mn.z, 0.0));
  float tf = min(mx.x, min(mx.y, mx.z));
  if (tf <= tn) discard;
  // The box's longest line of sight takes all the steps, shorter ones as many as they need.
  float full = 2.0 * length(uHalf);
  float steps = max(12.0, ceil(uSteps * min(1.0, 1.5 * (tf - tn) / full)));
  float dt = (tf - tn) / steps;
  float j = ign(gl_FragCoord.xy);
  // Detail finer than a step would only be grain.
  float l = max(0.0, log2(dt * 12.0));
  vec3 col = vec3(0.0);
  vec3 Tr = vec3(1.0);
  // Counted loop, and the spine searched once per step: a second search with a `continue` hung the
  // Windows (D3D) shader compiler and lost the context.
  float i = 0.0;
  for (int n = 0; n < 220; n++) {
    if (i >= steps || Tr.r < 0.02) break;
    vec3 e;
    vec3 k;
    float gap = field(uCamObj + rd * (tn + (i + j) * dt), l, e, k);
    vec3 x = exp(-k * dt * uFade);
    col += Tr * e * dt * (0.5 + 0.5 * x);
    Tr *= x;
    i += 1.0 + floor(gap / dt);
  }
  col *= uGain;
  col /= 1.0 + 0.4 * max(col.r, max(col.g, col.b));
  gl_FragColor = vec4(col * uFade, dot(Tr, vec3(0.34, 0.4, 0.26)));
}
