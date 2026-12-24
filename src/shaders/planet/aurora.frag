// Polar lights: curtains standing on the two auroral ovals (about 20° from the geomagnetic poles,
// reaching further out on the night side), marched along the view ray in the planet's rotating frame.
// Green oxygen light low down (100–200 km), red above it; folds drift slowly. Night side only.

#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_planet>
#include <space_value>

uniform vec3 uCamLocal;
uniform vec3 uSunDirLocal;
uniform vec3 uPole;        // geomagnetic north pole, rotating frame
uniform float uTop;
uniform float uTime;
uniform float uIntensity;
uniform sampler2D uOval;   // chance of lights by place (NOAA's OVATION), while it is of now
uniform float uOvalOn;

varying vec3 vLocal;

void main() {
  #include <logdepthbuf_fragment>
  vec3 rd = normalize(vLocal - uCamLocal);
  vec3 ro = nearCamera(uCamLocal, vLocal, rd);
  vec2 a = raySphere(ro, rd, uTop);
  if (a.x > a.y || a.y < 0.0) discard;
  float t0 = max(a.x, 0.0);
  float t1 = a.y;
  vec2 g = raySphere(ro, rd, 1.0);
  if (g.x < g.y && g.x > 0.0) {
    if (cutAway(ro + rd * g.x)) discard;
    t1 = min(t1, g.x);
  }

  const int STEPS = 26;
  float dt = (t1 - t0) / float(STEPS);
  // Break up the steps: a fixed pattern per pixel.
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vFoot = 0.0;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = ro + rd * (t0 + (float(i) + jitter) * dt);
    float r = length(p);
    float h = (r - 1.0) / (uTop - 1.0);
    if (h < 0.12 || h > 1.0) continue;
    vec3 n = p / r;
    float night = smoothstep(0.08, -0.22, dot(n, uSunDirLocal));
    if (night <= 0.0) continue;
    float m = dot(n, uPole);
    float colat = acos(clamp(abs(m), 0.0, 1.0));
    float chance = 0.0;
    if (uOvalOn > 0.5) {
      chance = textureLod(uOval, vec2(atan(-n.z, n.x) / 6.283185307, asin(clamp(n.y, -1.0, 1.0)) / 3.141592654 + 0.5), 0.0).r;
      if (chance < 0.02) continue;
    } else if (colat < 0.16 || colat > 0.58) continue;
    vec3 q = n - uPole * m;
    // Folds of the curtain, large and small.
    float bend = (vNoise(q * 9.0 + uTime * 0.012) - 0.5) * 0.085 + (vNoise(q * 34.0 - uTime * 0.03) - 0.5) * 0.035;
    float x = colat - 0.325 - 0.05 * night - bend;
    float sheet = exp(-pow(x / 0.012, 2.0)) + 0.55 * exp(-pow((x - 0.045) / 0.009, 2.0)) + 0.1 * exp(-pow(x / 0.06, 2.0));
    if (uOvalOn > 0.5) {
      // Curtains wherever the map has lights: folded lines along the oval, denser where they are likelier.
      float fold = abs(fract((colat + bend) * 26.0) - 0.5);
      sheet = smoothstep(0.02, 0.5, chance) * (1.5 * exp(-pow(fold / 0.16, 2.0)) + 0.16);
    }
    if (sheet < 0.01) continue;
    // Vertical rays: noise that does not change with height.
    float rays = 0.35 + 0.9 * vNoise(n * 210.0 + uTime * 0.05) * vNoise(n * 60.0 - uTime * 0.02);
    float stir = smoothstep(0.25, 0.7, vNoise(q * 4.0 + uTime * 0.006 + 3.0));
    float low = smoothstep(0.12, 0.2, h) * exp(-max(h - 0.22, 0.0) * 7.5);
    float high = smoothstep(0.3, 0.55, h) * exp(-max(h - 0.55, 0.0) * 4.0);
    sum += (vec3(0.16, 1.0, 0.42) * low + vec3(0.75, 0.12, 0.28) * high * 0.4) * sheet * rays * night * (0.25 + stir) * dt;
  }
  vec3 col = sum * uIntensity;
  if (max(col.r, max(col.g, col.b)) < 0.0015) discard;
  gl_FragColor = vec4(col, 1.0);
}
