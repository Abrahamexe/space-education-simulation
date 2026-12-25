// The glowing gas of the first 380 thousand years, and the light it left: while the fog is thick its billows stand close
// by; as it clears one sees ever farther into it, so the same billows shrink on the sky, redden and go dark. Its colour is
// that of its temperature; how strongly it is mottled is drawn.
#include <common>
#include <space_value>
uniform vec3 uRight; uniform vec3 uTop; uniform vec3 uFront; uniform vec2 uLens; uniform vec2 uShift;
uniform vec3 uTint;
uniform float uLight;
uniform float uFar;     // how far one sees: the billows' number across the sky
uniform float uClear;   // 0: thick fog, 1: clear
uniform float uTime;
varying vec2 vP;

float billow(vec3 d, float far, float k) {
  vec3 p = d * far + k * 17.0;
  vec3 w = vWarp(p * 0.55 + uTime * 0.03, 0.5 * far, 3);
  float a = vFbm(p + w * 1.8 - uTime * vec3(0.02, 0.05, 0.03), far, 6);
  // Ripples of sound: rings of denser and thinner gas.
  float s = vRidge(p * 0.8 + w * 1.2 + uTime * 0.025, far, 5);
  return 0.62 * a + 0.38 * s;
}

void main() {
  vec2 q = vP + uShift;
  vec3 d = normalize(uFront + uRight * q.x * uLens.x + uTop * q.y * uLens.y);
  vFoot = length(fwidth(d));
  // Between tenfold depths two pictures melt into each other: one moves away without end.
  float n = mix(billow(d, uFar, 1.0), billow(d, uFar * 2.6, 2.0), 0.4);
  float m = (n - 0.44) * mix(2.2, 4.4, uClear);
  vec3 cool = uTint * uTint * vec3(0.9, 0.62, 0.5);
  vec3 c = mix(cool, mix(uTint, vec3(1.0), 0.18), clamp(0.5 + m, 0.0, 1.0));
  c *= max(0.42 + 0.75 * m, 0.03) + 0.5 * pow(max(m, 0.0), 2.0);
  // Thick fog: a glow all round that hides its own depth.
  c = mix(c, uTint * (0.62 + 0.5 * m), 0.35 * (1.0 - uClear));
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  gl_FragColor = vec4(max(c * uLight + dither / 400.0 * step(0.001, uLight), 0.0), 1.0);
}
