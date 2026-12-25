// The layers a giant Sun sheds with each pulse: shells of gas and dust that drift outwards one after another. How much
// there is follows the model's loss of mass; the shells' number, pace and threads are drawn.
#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_value>
uniform vec3 uEye;     // AU, the Sun in the middle
uniform float uR;      // the mesh's radius (AU)
uniform float uSun;    // the Sun's radius (AU)
uniform float uTime;
uniform float uFade;   // how much is being shed, 0..1
varying vec3 vObj;

void main() {
  #include <logdepthbuf_fragment>
  vec3 d = normalize(vObj * uR - uEye);
  float B = dot(uEye, d);
  float c = dot(uEye, uEye);
  float D = B * B - c + uR * uR;
  if (D <= 0.0) discard;
  float t0 = max(-B - sqrt(D), 0.0);
  float t1 = -B + sqrt(D);
  // Behind the Sun nothing is seen.
  float S = B * B - c + uSun * uSun;
  if (S > 0.0 && B < 0.0) t1 = min(t1, -B - sqrt(S));
  if (t1 <= t0) discard;
  const int N = 40;
  float dt = (t1 - t0) / float(N);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.0);
  float through = 1.0;
  const float GAP = 1.35; // AU between shells
  for (int i = 0; i < N + vNone; i++) {
    vec3 p = uEye + d * (t0 + (float(i) + j) * dt);
    float r = length(p);
    float x = r - uSun;
    if (x < 0.0) continue;
    vec3 n = p / r;
    float bend = vFbm(n * 2.6 + 4.0, 2.6, 3) - 0.5;
    float f = (r + bend * 1.5) / GAP - uTime / 7.5;
    float id = floor(f);
    float u = fract(f) - 0.5;
    vec3 k = vHash3(vec3(mod(id, 97.0), 3.0, 11.0));
    // Lit up while it is young, spread thin as it goes.
    float wall = exp(-u * u / 0.012) * (0.45 + 0.75 * k.x);
    float thread = vRidge(n * 3.6 + k * 40.0 + u * 0.35, 3.6, 5);
    float cloud = vFbm(n * 2.1 + k.zxy * 30.0, 2.1, 4);
    float rho = wall * (0.03 + 3.6 * thread * thread * thread * 1.6) * smoothstep(0.28, 0.62, cloud);
    rho *= smoothstep(0.0, 0.5 * uSun, x) * exp(-x * 0.42) * (1.0 - smoothstep(0.6 * uR, 0.98 * uR, r));
    vec3 tint = mix(vec3(1.0, 0.45, 0.17), vec3(0.62, 0.17, 0.08), smoothstep(0.2, 3.2, x));
    sum += through * tint * rho * dt * 0.62;
    through *= exp(-rho * dt * 0.35);
  }
  gl_FragColor = vec4(sum * uFade, mix(1.0, through, uFade));
}
