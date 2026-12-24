// Gas and dust drawn as a solid body: ray-marched in the structure's own frame (GasBody.ts). MODEL:
// 1 bubble wall, 2 chain of star-forming clouds, 3 ring, 4 braided stream, 5 stretched dwarf galaxy,
// 6 arched filaments, 7 dust lit by stars, 8 pulsar wind, 9 supernova remnant, 10 ionised gas round
// young stars, 11 planetary nebula. Writes light over what is behind it, dimmed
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
#if MODEL >= 9
uniform vec4 uForm;        // the shape's numbers (GasCloud.ts)
uniform vec3 uSeed;        // a shift of the noise, so no two clouds are alike
#endif

varying vec3 vObj;

#if MODEL >= 9
// The smooth noise on a turned grid: these are looked at along the box's z, where its repeats would line up into stripes.
vec3 Nt(vec3 p, float l) { return N(TU * p, l); }
#endif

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
  // Gone before the box ends, so that no straight side of it shows.
  float fo = exp(-dot(p, p) * 0.35) * smoothstep(0.12, 0.7, length(p)) * (1.0 - smoothstep(0.55, 0.98, length(p / uHalf) + N(p * 0.9 + uAxis, l).x * 0.3));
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
#elif MODEL == 9
  // uForm: shell, wind nebula of a pulsar inside, age (0 a young knotty ball .. 1 an old broken shell), minor / major axis.
  vec3 q = p / vec3(1.0, uForm.w, 0.5 + 0.5 * uForm.w);
  float r0 = length(q);
  if (r0 > 1.36) return (r0 - 1.32) * uForm.w;
  float age = uForm.z;
  vec3 w = Nt(q * 0.24 + uSeed, l);
  vec3 u = q + w * mix(0.3, 0.62, age) + Nt(q * 0.8 + uSeed, l) * 0.2 + Nt(q * 2.3 + uSeed, l) * 0.06;
  float r = length(u);
  float f = F(u * 6.0 + uSeed * 9.0, l);
  float f2 = F2(u * 14.0 + uSeed * 5.0, l);
  float f3 = F(u.zxy * 31.0, l);
  // Shocked gas is seen as threads: where a thin sheet is on edge. Threads run along the creases of the noise.
  float c1 = max(0.0, 1.0 - 4.6 * abs(F(u * 4.2 + uSeed * 3.0 + w * 0.8, l) - 0.5));
  float c2 = max(0.0, 1.0 - 4.6 * abs(F(u.yzx * 9.5 + uSeed * 7.0 + w, l) - 0.5));
  float thread = 1.5 * pow(c1, 5.0) + 1.1 * pow(c2, 5.0);
  thread *= 0.35 + 1.1 * smoothstep(0.35, 0.8, f2 * 0.6 + f3 * 0.5);
  // Two sheets of shocked gas, the hotter ahead of the cooler; both torn where the gas outside was thin.
  float torn = 0.06 + 0.94 * smoothstep(mix(-0.16, -0.02, age), mix(0.12, 0.2, age), w.y + 0.35 * w.x);
  float a = r - 0.86 - 0.03 * w.x;
  float b = r - 0.94 - 0.05 * w.z;
  float sa = exp(-a * a / mix(0.0042, 0.0026, age));
  float sb = exp(-b * b / mix(0.0014, 0.0009, age));
  // Which light leads differs from one to the next: hydrogen red, sulphur gold, oxygen green-blue.
  float h = fract(uSeed.x * 7.31);
  vec3 cool = mix(vec3(1.0, 0.16, 0.12), vec3(1.0, 0.42, 0.13), smoothstep(0.25, 0.75, h));
  vec3 hot = mix(vec3(0.1, 0.62, 0.72), vec3(0.2, 0.42, 1.0), smoothstep(0.3, 0.8, fract(uSeed.y * 5.17)));
  float side = smoothstep(-0.12, 0.14, w.z + 0.5 * w.x);
  vec3 lead = mix(cool, hot, side * mix(0.55, 0.85, h));
  em = lead * sa * torn * (0.012 + 3.0 * thread + 2.0 * thread * thread)
     + hot * sb * torn * (0.05 + 1.3 * f * f + 1.8 * pow(c2, 4.0));
  // Torn pieces of the star itself, still inside the shell of a young one.
  float k = r - 0.62 - 0.2 * w.x;
  float knots = smoothstep(0.72, 0.96, f2 * 0.7 + f3 * 0.45);
  em += mix(vec3(1.0, 0.45, 0.14), vec3(0.24, 0.9, 0.55), smoothstep(-0.05, 0.15, w.z)) * (knots * 0.9 + thread * thread * 0.9) * (1.0 - 0.6 * min(1.0, uForm.y)) * exp(-k * k / 0.022) * (1.0 - age);
  // Thin gas at millions of degrees fills it.
  em += vec3(0.16, 0.24, 0.95) * smoothstep(1.0, 0.6, r) * (0.004 + 0.07 * f * f) * mix(0.9, 0.5, age);
  em *= uForm.x * mix(0.6, 0.95, age);
  // A pulsar's wind: a pale blue glow in wisps round it, inside a cage of threads of the star's gas.
  vec3 pq = p / vec3(1.0, 0.72, 0.82) + w * 0.2;
  float pr = length(pq);
  float wisp = pow(max(0.0, 1.0 - abs(2.0 * F(vec3(pr * 9.0, pq.xy * 2.2) + uSeed, l) - 1.0)), 4.0);
  float wind = exp(-pr * pr * 9.0) * (0.05 + 0.32 * f * f + 0.5 * wisp * f) + exp(-pr * pr * 90.0) * 1.2;
  float cr = pr - 0.5 - 0.12 * w.y;
  float cage = exp(-cr * cr / 0.012);
  em += (vec3(0.3, 0.5, 1.0) * wind * 1.15 + mix(cool, vec3(0.3, 0.9, 0.6), side * 0.45) * thread * thread * cage * 1.5) * uForm.y;
  ab = vec3(0.7, 1.0, 1.4) * sa * torn * smoothstep(0.75, 1.0, f) * 0.8;
#elif MODEL == 10
  // uForm: how far the stars have blown their hole, dust, colour (0 hydrogen's rose .. 1 sulphur's gold), how ragged.
  vec3 w = Nt(p * 0.5 + uSeed, l);
  vec3 w2 = Nt(p * 1.5 + uSeed, l);
  vec3 q = p + w * uForm.w * 0.9 + w2 * 0.3;
  // The hole opens towards one side, more or less facing the Sun (the box's z): one that faces away stays
  // behind its own dust.
  vec3 side = normalize(fract(uSeed * 17.31) - 0.5 + vec3(0.0, 0.0, 0.62));
  float r = length(q);
  if (r > 1.42) return (r - 1.38) * 0.4;
  float lean = dot(p, side);
  float f = F(q * 3.2 + uSeed * 7.0, l);
  float f2 = F2(p * 7.5 + w2 * 1.2 + uSeed * 3.0, l);
  float f3 = F(p.yzx * 19.0 + w2 + uSeed, l);
  float hole = uForm.x * exp(1.15 * lean);
  // Depth into the cloud: its face is hollows, ridges and pillars.
  float x1 = r - hole - 0.75 * (f - 0.5) - 0.34 * (f2 - 0.5) - 0.13 * (f3 - 0.5) + 0.35 * w.y;
  float edge = smoothstep(1.3, 0.7, r + 0.5 * w.x);
  // The stars' light thins with distance. Each gas glows where that light still has the strength for it:
  // oxygen in the hole, hydrogen on the cloud's face, sulphur and nitrogen just under it.
  float lit = 1.0 / (0.3 + 2.6 * r * r);
  float o3 = smoothstep(0.02, -0.3, x1) * exp(-r * r / (0.16 + min(hole * hole, 0.5) * 0.4));
  float ha = exp(-x1 * x1 / 0.0055);
  float d2 = x1 - 0.1;
  float s2 = exp(-d2 * d2 / 0.006);
  float veil = smoothstep(-0.34, 0.0, x1) * smoothstep(0.1, 0.0, x1);
  vec3 cO = mix(vec3(0.14, 0.42, 1.0), vec3(0.06, 0.7, 0.8), uForm.z);
  vec3 cH = mix(vec3(1.0, 0.2, 0.34), vec3(1.0, 0.58, 0.14), uForm.z);
  vec3 cS = mix(vec3(0.8, 0.06, 0.12), vec3(0.95, 0.16, 0.05), uForm.z);
  em = cO * o3 * (0.05 + 0.8 * f * f)
     + cH * (ha * 2.3 + veil * f * f * 0.35) * lit
     + cS * s2 * 2.3 * lit
     // Starlight scattered by the dust outside.
     + vec3(0.2, 0.34, 1.0) * smoothstep(0.0, 0.2, x1) * f * f * 0.16;
  em *= edge;
  // Under its face the cloud is cold and dark.
  ab = vec3(0.75, 1.0, 1.25) * smoothstep(0.03, 0.2, x1) * edge * (3.0 + 7.0 * uForm.y);
#elif MODEL == 11
  // uForm: 0 round .. 1 two lobes, stretch along the axis, knots, size of the bright shell.
  float h = dot(p, uAxis);
  vec3 o = p - uAxis * h;
  vec3 w = Nt(p * 0.9 + uSeed, l);
  vec3 w2 = Nt(p * 2.6 + uSeed, l);
  float rr = length(o + w * 0.14 + w2 * 0.07);
  float bi = uForm.x;
  float ha = abs(h);
  if (max(rr, ha) > 1.12) return max(rr, ha) - 1.1;
  float r = length(p);
  // What sets one apart from the next: heat of the star, width of the shell, a second outflow, how worn.
  vec4 v = fract(vec4(uSeed * 23.17, dot(uSeed, vec3(9.1, 5.3, 7.7))));
  // Threads drawn out along the radius: gas swept outward.
  vec3 ray = p / max(r, 0.05);
  float f = F(ray * 5.5 + p * 2.5 + uSeed * 5.0, l);
  float f2 = F2(ray * 12.0 + p * 6.0 + uSeed * 3.0, l);
  float f3 = F(p.zxy * 26.0 + uSeed, l);
  float n = smoothstep(0.42, 1.0, f * 0.5 + f2 * 0.4 + f3 * 0.26);
  float c1 = max(0.0, 1.0 - 4.4 * abs(F(p * 4.6 + w2 * 0.8 + uSeed * 4.0, l) - 0.5));
  float c2 = max(0.0, 1.0 - 4.4 * abs(F(p.yzx * 10.0 + w2 + uSeed * 8.0, l) - 0.5));
  float fold = c1 * c1 * c1 + 0.7 * c2 * c2 * c2;
  // Round and oval ones: a shell, dented where the wind broke through. Two-lobed ones: a waist, and lobes opening from it.
  float dent = (0.05 + 0.16 * v.x) * (F(ray * 2.1 + uSeed * 11.0, 1.0) - 0.5);
  float shell = length(vec2(rr, h / uForm.y)) - uForm.w - dent;
  float prof = 0.08 + (0.36 + 0.2 * v.y) * smoothstep(0.0, 0.75, ha) * sqrt(max(0.0, 1.0 - ha * ha * 0.98));
  float lobe = (rr - prof) * 0.85;
  float d = mix(shell, lobe, bi) + w.y * 0.07;
  float in1 = smoothstep(0.02, -0.14, d);
  float th = mix(0.0007, 0.0042, v.y * v.y);
  float wall = exp(-d * d / th);
  float e2 = d + 0.15 + 0.12 * v.z + 0.08 * w.x;
  float second = exp(-e2 * e2 / (th * 1.4)) * smoothstep(0.3, 0.6, v.z);
  float out1 = d - 0.045 - 0.06 * f;
  float rim = exp(-out1 * out1 / 0.0016);
  float cap = smoothstep(1.08, 0.86, ha) * smoothstep(1.12, 0.9, rr);
  float knot = smoothstep(0.66, 0.98, f2 * 0.7 + f * 0.4);
  // The hotter the star, the farther out the gas is stripped to blue and green; a cool one leaves it red.
  float hot = smoothstep(0.05, 0.75, v.w);
  vec3 cIn = mix(vec3(0.16, 0.5, 0.85), vec3(0.24, 0.3, 1.0), v.x);
  vec3 cWall = mix(vec3(1.0, 0.42, 0.24), mix(vec3(0.08, 0.8, 0.6), vec3(0.08, 0.62, 0.95), v.x), hot);
  vec3 cRim = mix(vec3(1.0, 0.13, 0.12), vec3(1.0, 0.36, 0.08), v.z);
  // Old ones are worn: parts of the shell have faded into the gas around.
  float worn = mix(1.0, smoothstep(-0.14, 0.12, w.z + 0.4 * w.x), 0.75 * v.y);
  em = cWall * (wall * worn * (0.02 + 0.8 * n * n + 1.9 * fold * (0.25 + n)) + second * (0.03 + 0.7 * n * n + 0.8 * fold * n))
     + cIn * in1 * (0.012 + 0.2 * f * f + 0.4 * fold * n)
     + cRim * rim * worn * (0.3 + 0.7 * smoothstep(-0.15, 0.12, w2.z)) * (0.006 + 1.3 * n * n * n + 1.5 * fold * n + 1.8 * knot * uForm.z)
     + vec3(1.0, 0.62, 0.24) * wall * worn * n * n * 0.5;
  // What the star shed before: a wide faint halo with ripples.
  em += mix(cRim, cIn, 0.35 * v.z) * smoothstep(1.05, 0.55, r) * (0.006 + 0.09 * f * f) * (0.75 + 0.25 * cos(r * 38.0)) * (1.0 - in1) * mix(0.25, 1.1, v.x);
  // The waist's dusty ring.
  float g = exp(-h * h / 0.004) * smoothstep(0.42, 0.2, rr) * smoothstep(0.05, 0.14, rr) * bi;
  em += vec3(1.0, 0.66, 0.36) * g * n;
  ab = vec3(0.7, 1.0, 1.4) * (g * 5.0 + knot * rim * uForm.z * 3.0);
  em *= cap;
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
