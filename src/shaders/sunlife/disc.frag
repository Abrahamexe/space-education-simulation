// The disc of gas and dust the planets grow in, round the newborn Sun: marched through a flared slab, lit from the
// middle along its faces. Drawn after pictures of such discs (ALMA, SPHERE): rings, gaps where giants grow, arcs that
// the faster inner turns wind up. Its shape is not computed.
#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_value>
uniform vec3 uEye;     // the camera, AU, the disc's own axes
uniform float uR;      // the mesh's radius (AU)
uniform float uTime;
uniform float uFade;
varying vec3 vObj;

/** Clumps carried round at each distance's own speed; two takes in turn, so that they never wind up for good. */
float swirl(vec3 p, float r) {
  float w = 1.5 / (r * sqrt(r) + 0.6);
  float s = 0.0;
  for (int i = 0; i < 2 + vNone; i++) {
    float u = fract(uTime / 26.0 + 0.5 * float(i));
    float a = atan(p.z, p.x) + w * 26.0 * (u - 0.5) + 1.6 * log(r + 0.2);
    s += (1.0 - abs(2.0 * u - 1.0)) * vFbm(vec3(cos(a) * 1.7 + 5.0, 8.5 * log(r) + float(i) * 9.0, sin(a) * 1.7), 1.0, 5);
  }
  return s;
}

void main() {
  #include <logdepthbuf_fragment>
  vec3 d = normalize(vObj * uR - uEye);
  const float TOP = 1.9;
  float dy = abs(d.y) < 1e-4 ? 1e-4 : d.y;
  float a = (-TOP - uEye.y) / dy;
  float b = (TOP - uEye.y) / dy;
  float B = dot(uEye, d);
  float D = B * B - dot(uEye, uEye) + uR * uR;
  if (D <= 0.0) discard;
  float t0 = max(max(min(a, b), -B - sqrt(D)), 0.0);
  float t1 = min(max(a, b), -B + sqrt(D));
  if (t1 <= t0) discard;
  const int N = 46;
  float dt = (t1 - t0) / float(N);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.0);
  float through = 1.0;
  for (int i = 0; i < N + vNone; i++) {
    vec3 p = uEye + d * (t0 + (float(i) + j) * dt);
    float r = length(p.xz);
    if (r < 0.3 || r > uR) continue;
    float h = 0.036 * pow(r, 1.22) + 0.012;
    float z = p.y / h;
    if (abs(z) > 3.4) continue;
    float s = swirl(p, r);
    float rings = 1.0 + 0.45 * sin(7.0 * log(r) + 1.2) + 0.45 * sin(19.0 * log(r) + 2.0 * s);
    float gap = 1.0 - 0.86 * exp(-pow((r - 5.2) / 0.55, 2.0)) - 0.7 * exp(-pow((r - 9.6) / 0.8, 2.0));
    float sheet = smoothstep(0.3, 0.75, r) * pow(r, -0.75) * rings * gap * (0.1 + 5.2 * s * s * s * s * 4.0) * (1.0 - smoothstep(0.45 * uR, 0.95 * uR, r));
    float rho = sheet * exp(-0.5 * z * z);
    if (rho < 1e-4) continue;
    // The star shines along the faces; the middle of the disc lies in its own shade.
    float lit = exp(-2.6 * min(sheet, 1.0) * exp(-0.5 * z * z));
    vec3 dust = mix(vec3(1.0, 0.56, 0.25), vec3(0.6, 0.27, 0.17), smoothstep(1.0, 13.0, r));
    vec3 glow = dust * lit * (5.6 / (r + 0.6) + 0.18) + vec3(1.0, 0.4, 0.12) * 5.0 * exp(-r * 1.1);
    float k = rho * dt / h * 0.5;
    float seen = 1.0 - exp(-k);
    sum += through * glow * seen * 0.85;
    through *= 1.0 - 0.92 * seen;
    if (through < 0.02) break;
  }
  gl_FragColor = vec4(sum * uFade, mix(1.0, through, uFade));
}
