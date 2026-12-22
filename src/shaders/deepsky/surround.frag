// The gas and dust a nebula sits in, as a small volume round its photograph (Surround.ts): threads of
// gas in the colours of the picture's own rim, fading outwards, with dust between them. The photograph
// itself stays untouched: where it shows, this gives way. Units: picture widths.
// Output: light added, and what is left of the light from behind (alpha).

#include <common>
#include <logdepthbuf_pars_fragment>

precision highp sampler3D;

uniform sampler3D uN;
uniform sampler3D uFil;
uniform sampler2D uTint;   // the rim's colours carried outwards, over the whole box
uniform sampler2D uEdge;   // the picture's footprint
uniform vec3 uCamObj;
uniform vec3 uHalf;        // box half size
uniform vec2 uWH;          // picture size
uniform vec2 uMid;         // picture centre in the box's frame
uniform float uGas;
uniform float uDust;
uniform float uFade;
uniform vec3 uSeed;
uniform float uSteps;

varying vec3 vObj;

const mat3 TURN = mat3(0.737, 0.328, 0.591, -0.591, 0.737, 0.328, -0.328, -0.591, 0.737);

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

void main() {
  #include <logdepthbuf_fragment>
  vec3 ro = uCamObj;
  vec3 rd = normalize(vObj - uCamObj);
  // An ellipsoid inside the box: no faces, no corners.
  vec3 o = ro / uHalf;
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
  vec3 col = vec3(0.0);
  vec3 T = vec3(1.0);
  for (int i = 0; i < 40; i++) {
    if (float(i) >= uSteps) break;
    vec3 p = ro + rd * (tn + (float(i) + j) * dt);
    vec3 e = p / uHalf;
    float rim = 1.0 - smoothstep(0.55, 1.0, length(e));
    if (rim <= 0.0) continue;
    vec3 q = TURN * p * 0.62 + uSeed;
    vec3 w = texture(uN, q * 0.8).xyz - 0.5;
    q += w * 0.26;
    float n = texture(uFil, q).x * 1.15;
    float n2 = texture(uFil, q.yzx * 2.6 + 0.3).x * 1.15;
    vec4 s = texture(uN, q * 0.38 + 0.17);
    // Close to the nebula the gas is lit by it; clouds reach further out than the gaps between them.
    float r = length(vec3((p.xy - uMid) / vec2(1.0, 0.92), p.z * 1.5));
    float cloud = smoothstep(0.3, 0.72, s.x);
    float lit = exp(-pow(max(0.0, r - 0.3) / 0.24, 1.15) * (1.75 - 1.5 * cloud));
    // A sheet of threads rather than a fog: thin along the line of sight, dark between.
    float sheet = exp(-pow((p.z + (s.x - 0.5) * 0.5) / 0.17, 2.0));
    float gas = (0.012 + 6.0 * n * n * n * n * (0.15 + 1.6 * n2 * n2)) * smoothstep(0.36, 0.72, s.y) * lit * sheet;
    // Where the photograph shows, it is the gas.
    vec2 puv = (p.xy - uMid) / uWH + 0.5;
    float photo = all(greaterThan(puv, vec2(0.0))) && all(lessThan(puv, vec2(1.0))) ? smoothstep(0.3, 0.74, texture2D(uEdge, puv).r) : 0.0;
    // Towards its frame the picture hands over along the threads, never along its straight edge.
    vec2 pq = abs(puv - 0.5) * 2.0;
    pq *= pq;
    photo *= 1.0 - smoothstep(0.62, 1.0, sqrt(sqrt(dot(pq, pq))) + (n - 0.45) * 0.45);
    float open = 1.0 - photo * (1.0 - smoothstep(0.12, 0.3, abs(p.z)));
    vec3 tint = texture2D(uTint, e.xy * 0.5 + 0.5).rgb;
    float dust = smoothstep(0.45, 0.85, s.z) * (0.2 + 1.3 * n2) * rim * open;
    vec3 a = exp(-vec3(0.8, 1.0, 1.25) * dust * uDust * dt);
    col += T * tint * gas * uGas * rim * open * dt;
    T *= a;
  }
  col *= uFade;
  float t = mix(1.0, dot(T, vec3(0.34, 0.4, 0.26)), uFade);
  if (isnan(col.r + col.g + col.b + t)) discard;
  gl_FragColor = vec4(col, t);
}
