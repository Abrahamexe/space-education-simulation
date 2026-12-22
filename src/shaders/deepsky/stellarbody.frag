// An elliptical galaxy as a body (StellarBody.ts): the light of its old stars summed along the line of
// sight, by the measured profile, and the dusty disc of a swallowed spiral inside it (Centaurus A).
// Units: the body's radius. Output: light added, and what is left of the light from behind (alpha).

#include <common>
#include <logdepthbuf_pars_fragment>

uniform vec3 uCam;
uniform vec3 uTint;
uniform float uK;
uniform float uFade;
uniform float uSteps;
uniform float uRe;    // effective radius
uniform vec3 uShape;  // cos, sin of the major axis on the sky; axis ratio
#ifdef DUST
uniform mat3 uDisc;   // rows: major axis, minor axis in the plane, pole
uniform float uDustR;
#endif

varying vec3 vP;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1) * 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + 1.0), f.x), f.y),
    f.z);
}

float clouds(vec3 p) {
  return noise(p) * 0.5 + noise(p * 2.1 + 3.0) * 0.28 + noise(p * 4.3 + 7.0) * 0.15 + noise(p * 8.7) * 0.07;
}

void main() {
  #include <logdepthbuf_fragment>
  vec3 rd = normalize(vP - uCam);
  float b = dot(uCam, rd);
  float h = b * b - dot(uCam, uCam) + 1.0;
  if (h <= 0.0) discard;
  h = sqrt(h);
  float t0 = max(-b - h, 0.0);
  float t1 = -b + h;
  if (t1 <= t0) discard;
  float mid = clamp(-b, t0, t1);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 col = vec3(0.0);
  vec3 T = vec3(1.0);
  for (int i = 0; i < 96; i++) {
    if (float(i) >= uSteps) break;
    // The steps crowd round the point nearest to the centre, where the light is.
    float u = (float(i) + j) / uSteps * 2.0 - 1.0;
    float side = u < 0.0 ? mid - t0 : t1 - mid;
    float dt = 4.0 * abs(u) / uSteps * side;
    if (dt <= 0.0) continue;
    vec3 p = uCam + rd * (mid + abs(u) * u * side);
    vec3 q = vec3(dot(p.xy, uShape.xy), dot(p.xy, vec2(-uShape.y, uShape.x)) / uShape.z, p.z / (0.5 + 0.5 * uShape.z));
    float r = length(q);
    // de Vaucouleurs' law in space (Prugniel & Simien 1997): a steep centre and long wings.
    float x = r / uRe + 0.012;
    float rho = pow(x, -0.855) * exp(-7.67 * (pow(x, 0.25) - 1.0)) * (1.0 - smoothstep(0.6, 1.0, r));
    // Richer in heavy elements, and redder, towards the middle.
    vec3 light = uTint * mix(vec3(1.0, 0.96, 0.9), vec3(0.94, 0.99, 1.12), smoothstep(0.05, 0.6, r)) * rho * 0.42;
    vec3 ab = vec3(0.0);
#ifdef DUST
    vec3 d = uDisc * p / uDustR;
    float R = length(d.xy);
    if (R < 1.1) {
      // Warped: its rings are tilted against one another (Quillen et al. 2006).
      float y = d.z - R * 0.2 * sin(atan(d.y, d.x) + R * 3.2);
      float thick = 0.028 + 0.05 * R;
      float g = exp(-y * y / (thick * thick)) * smoothstep(0.09, 0.28, R) * (1.0 - smoothstep(0.66, 1.0, R));
      if (g > 0.01) {
        vec3 at = vec3(d.xy, y * 1.5) * 5.0;
        ab = vec3(0.62, 1.0, 1.45) * g * smoothstep(0.3, 0.62, clouds(at)) * 21.0 / uDustR;
        // Young stars and glowing hydrogen in the dust.
        light += (vec3(1.0, 0.5, 0.42) * smoothstep(0.55, 0.72, clouds(at * 1.5 + 5.0)) * 0.9
          + vec3(0.5, 0.65, 1.0) * smoothstep(0.5, 0.75, clouds(at * 1.3 + 9.0)) * 0.7) * g * 0.46 / uDustR;
      }
    }
#endif
    col += T * light * dt;
    T *= exp(-ab * dt);
  }
  col *= uK;
  col /= 1.0 + 0.55 * max(col.r, max(col.g, col.b));
  gl_FragColor = vec4(col * uFade, mix(1.0, dot(T, vec3(0.34, 0.4, 0.26)), uFade));
}
