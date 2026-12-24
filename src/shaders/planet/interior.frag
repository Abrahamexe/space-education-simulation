// The inside of a cut-open planet. Drawn on a unit sphere: the view ray is followed through the wedge that has
// been taken out until it meets one of the two cut faces, or the innermost layer, which is left whole.
#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_planet>
#include <space_value>

#define MAX_LAYERS 6
uniform vec3 uCamLocal;
uniform int uCount;
uniform float uR[MAX_LAYERS];      // outer radius, from outside in
uniform vec3 uColor[MAX_LAYERS];
uniform vec4 uLook[MAX_LAYERS];    // glow, soft upper edge, streaky (liquid, gas), grain (rock, ice)
uniform int uPick;                 // layer pointed at in the list, or -1

varying vec3 vLocal;
varying float vW;

void main() {
  vec3 ro = uCamLocal;
  float span = length(vLocal - ro);
  vec3 rd = (vLocal - ro) / span;
  vec2 s = raySphere(ro, rd, 1.0);
  if (s.x > s.y || !cutAway(ro + rd * max(s.x, 0.0))) discard;

  float best = 1e9;
  vec3 n = vec3(0.0);
  float core = uR[uCount - 1];
  float a = -dot(ro, uCutA) / dot(rd, uCutA);
  vec3 p = ro + rd * a;
  if (a > s.x && dot(p, uCutB) > 0.0 && dot(p, p) < 1.0) { best = a; n = uCutA; }
  float b = -dot(ro, uCutB) / dot(rd, uCutB);
  p = ro + rd * b;
  if (b > s.x && b < best && dot(p, uCutA) > 0.0 && dot(p, p) < 1.0) { best = b; n = uCutB; }
  vec2 c = raySphere(ro, rd, core);
  bool ball = c.x < c.y && c.x > s.x && c.x < best;
  if (ball) best = c.x;
  if (best > 1e8) discard;

  p = ro + rd * best;
  float r = ball ? core : length(p);
  if (ball) n = p / core;
  float px = ball ? 1e-4 : max(fwidth(r), 1e-5);
  if (px > 0.05) px = 0.003;

  int i = uCount - 1;
  if (!ball) for (int k = uCount - 1; k > 0; k--) if (r > uR[k]) i = k - 1;
  vec4 look = uLook[i];
  vec3 col = uColor[i];
  float glow = look.x;
  float lower = i < uCount - 1 ? uR[i + 1] : 0.0;
  // How far down through its own layer.
  float down = clamp((uR[i] - r) / max(uR[i] - lower, 1e-4), 0.0, 1.0);

  // A gradual boundary: the two layers run into one another.
  if (i < uCount - 1 && uLook[i + 1].y > 0.5) {
    float m = smoothstep(lower + 0.1, lower - 0.0, r) * 0.5;
    col = mix(col, uColor[i + 1], m);
    glow = mix(glow, uLook[i + 1].x, m);
  }
  if (look.y > 0.5 && !ball) {
    float m = smoothstep(uR[i] - 0.1, uR[i], r) * 0.5;
    col = mix(col, uColor[i - 1], m);
    glow = mix(glow, uLook[i - 1].x, m);
  }

  // What the material looks like: grains in rock and ice, slow turning streaks in what flows.
  vFoot = length(fwidth(p));
  if (vFoot > 0.05) vFoot = 0.003;
  vec3 q = p + 7.3 * n;
  float coarse = vFbm(q * 9.0, 9.0, 5);
  float fine = vFbm(q * 70.0, 70.0, 4);
  vec3 dir = p / max(r, 1e-4);
  float swirl = vFbm(vec3(dir * 5.0) + vec3(r * 26.0) + (coarse - 0.5) * 3.0, 9.0, 5);
  float grain = (coarse - 0.5) * 0.55 + (fine - 0.5) * 0.5;
  float flow = (swirl - 0.5) * 0.75 + (coarse - 0.5) * 0.25;
  col *= 1.0 + grain * look.w + flow * look.z;
  // Convection: warmer upwellings in what is hot enough to move.
  glow *= 1.0 + 0.7 * flow * look.z + 0.35 * grain;

  // Deeper is hotter and, towards the next layer up, a little darker: the bands read as solid shells.
  col *= mix(0.82, 1.06, smoothstep(0.0, 0.35, down));
  vec3 heat = mix(col, col * vec3(1.35, 1.0, 0.72), glow);
  // Lit from over the viewer's shoulder, so that the two faces and the ball tell apart.
  vec3 L = normalize(-rd + vec3(0.0, 0.55, 0.0) + 0.35 * cross(rd, vec3(0.0, 1.0, 0.0)));
  float lit = 0.34 + 0.66 * max(dot(n, L), 0.0);
  lit = mix(lit, 1.0, glow * 0.55);
  // The faces fall into shade where they meet, and round the ball that stands out of them.
  if (!ball) {
    float axis = length(p - n * dot(p, n) - vec3(0.0, p.y, 0.0));
    lit *= 0.72 + 0.28 * smoothstep(0.0, 0.3, axis);
    lit *= 0.6 + 0.4 * smoothstep(core, core + 0.09 + core * 0.25, r);
  } else {
    float rim = 1.0 - max(dot(n, -rd), 0.0);
    lit *= 1.0 - 0.45 * rim * rim;
  }
  col = heat * lit * (0.62 + 0.75 * glow);

  // A thin line at each sharp boundary, its brightness that of the hotter side.
  if (!ball) {
    for (int k = 1; k < uCount; k++) {
      if (uLook[k].y > 0.5) continue;
      float e = 1.0 - smoothstep(0.6, 1.7, abs(r - uR[k]) / px);
      col = mix(col, col * 0.35 + uColor[k] * uLook[k].x * 0.5, e * 0.75);
    }
  }
  if (uPick >= 0) col = i == uPick ? col * 1.18 : col * 0.32;

  gl_FragColor = vec4(col, 1.0);
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
  float w = vW * best / span;
  gl_FragDepth = log2(1.0 + w * 1e8) / (2.0 / logDepthBufFC + 26.575425);
  #endif
}
