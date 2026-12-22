// A spiral galaxy's disc, turning by its rotation curve. Every star keeps its radius; a two-armed
// density wave passes over them, so the arms stay while the stars stream through.
attribute vec4 orbit;     // radius, start angle, height, random
attribute vec2 omega;     // angular speed: measured, expected (rad / Myr)

uniform float uTimeObs;
uniform float uTimeVis;
uniform float uScale;
uniform float uHaze;      // 1: large soft clouds, 0: stars
uniform float uMax;       // edge radius
uniform float uLight;
uniform float uWave;      // turn of the wave (rad)

varying vec3 vColor;

void main() {
  float r = orbit.x;
  float a = orbit.y + omega.x * uTimeObs + omega.y * uTimeVis;
  vec4 mv = modelViewMatrix * vec4(r * cos(a), orbit.z, r * sin(a), 1.0);
  float depth = max(-mv.z, 1e-3);
  float unit = length(modelViewMatrix[0].xyz);

  float x = r / uMax;
  float wave = 0.5 + 0.5 * cos(2.0 * (a - uWave + log(max(r, 0.2)) * 2.3));
  float arm = pow(wave, 3.0) * smoothstep(0.03, 0.16, x);
  float bulge = exp(-x * x * 90.0);
  vec3 old = vec3(1.0, 0.74, 0.48);
  vec3 young = vec3(0.5, 0.66, 1.0);
  vec3 c = mix(mix(old, young, smoothstep(0.02, 0.5, x)), young * vec3(0.9, 1.0, 1.1), arm * 0.7);
  float bright = 0.35 + 1.5 * arm + 1.3 * bulge;
  // Here and there on the arms: glowing hydrogen where stars are born.
  float knot = step(0.955, orbit.w) * smoothstep(0.35, 0.8, arm);
  c = mix(c, vec3(1.0, 0.34, 0.5), knot * 0.85);
  bright *= 1.0 + knot * 1.4;
  bright *= 1.0 - smoothstep(0.8, 1.0, x);

  float size = mix(0.05 + 0.09 * pow(orbit.w, 8.0), (0.55 + 1.4 * x) * (1.0 - 0.6 * knot), uHaze) * unit * uScale / depth;
  float px = clamp(size, mix(1.5, 3.0, uHaze), mix(7.0, 120.0, uHaze));
  float k = size / px;
  vColor = c * (bright * uLight * min(k * k, 1.0) * mix(1.0, 1.0 / (0.3 + 2.2 * x), uHaze));
  gl_PointSize = px;
  gl_Position = projectionMatrix * mv;
}
