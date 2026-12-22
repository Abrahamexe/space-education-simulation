// A comet's two tails as glowing gas, marched along the view ray through one ball that holds both.
//  - Ion tail: straight away from the Sun, narrow, made of threads that kink and stream outwards.
//  - Dust tail: broad and curved, since grains keep the orbit's motion while sunlight pushes them;
//    faint bands across it are dust let go at the same moment (striae).

#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_value>

uniform vec3 uNucleus;
uniform vec3 uAntiSun;
uniform vec3 uVelocity;
uniform float uLength;
uniform float uActivity;
uniform float uTime;
uniform vec3 uBallCentre;
uniform float uBallRadius;
uniform vec3 uIonColor;
uniform vec3 uDustColor;

varying vec3 vWorld;

void main() {
  #include <logdepthbuf_fragment>
  // Everything in tail lengths, from the nucleus.
  vec3 rd = normalize(vWorld - cameraPosition);
  vec3 ro = (cameraPosition - uNucleus) / uLength;
  vec3 oc = (cameraPosition - uBallCentre) / uLength;
  float R = uBallRadius / uLength;
  float b = dot(oc, rd);
  float disc = b * b - dot(oc, oc) + R * R;
  if (disc <= 0.0) discard;
  float s = sqrt(disc);
  float t0 = max(-b - s, 0.0);
  float t1 = -b + s;
  if (t1 <= t0) discard;

  vec3 A = uAntiSun;
  vec3 side = normalize(uVelocity - A * dot(uVelocity, A) + 1e-5);
  vec3 up = cross(A, side);
  const int STEPS = 44;
  float dt = (t1 - t0) / float(STEPS);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float air = mix(0.12, 1.0, smoothstep(0.01, 0.16, length(ro)));
  vFoot = 0.0;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = ro + rd * (t0 + (float(i) + jitter) * dt);
    float x = dot(p, A);
    if (x < -0.03 || x > 1.05) continue;
    float a = clamp(x, 0.0, 1.0);
    float y = dot(p, side);
    float z = dot(p, up);
    // The tails leave the head as a rounded front, not a cut; from beside the nucleus they are thin air.
    float start = smoothstep(-0.02, 0.05, x - 0.5 * length(vec2(y, z))) * air;
    if (start <= 0.0) continue;

    // Ion tail.
    float kink = (vNoise(vec3(x * 5.0 - uTime * 0.12, 1.0, 2.0)) - 0.5) * 0.03 * a;
    float wi = 0.006 + 0.034 * a;
    float qi = length(vec2(y - kink, z)) / wi;
    if (qi < 3.0) {
      float th = vRidge(vec3(y / wi * 1.1, z / wi * 1.1, x * 2.2 - uTime * 0.16), 2.0, 4);
      sum += uIonColor * exp(-qi * qi * 0.9) * (0.25 + 1.9 * th * th) * pow(1.0 - a, 1.3) * start * dt * 11.0 / (1.0 + a * 5.0);
    }

    // Dust tail: its axis bends back along the orbit.
    float bend = -0.62 * a * a - 0.05 * a;
    float wy = 0.012 + 0.17 * a;
    float wz = 0.01 + 0.05 * a;
    float dy = (y - bend) / wy;
    float dz = z / wz;
    float q = dy * dy * (dy > 0.0 ? 1.7 : 0.75) + dz * dz;
    if (q < 7.0) {
      float striae = vFbm(vec3((y + x * 0.55) * 26.0, x * 5.0, 3.0 + z * 6.0) - vec3(0.0, uTime * 0.03, 0.0), 1.0, 4);
      sum += uDustColor * exp(-q) * (0.45 + 1.1 * striae) * pow(1.0 - a, 1.5) * start * dt * 6.5 / (1.0 + a * 9.0);
    }
  }
  vec3 col = sum * uActivity;
  if (max(col.r, max(col.g, col.b)) < 0.0012) discard;
  gl_FragColor = vec4(col, 1.0);
}
