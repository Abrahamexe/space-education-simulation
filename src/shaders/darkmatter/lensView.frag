// A galaxy cluster as a gravitational lens, seen by ray tracing: each pixel looks up where its line
// of sight ends on the sky behind (thin lens, softened isothermal masses), so arcs and double images
// form by themselves as the mass drifts in front of the far galaxies.
uniform sampler2D uSky;
uniform float uAspect;
uniform float uPower;     // 0: no mass
uniform vec2 uLens;       // centre (half-heights)
uniform float uSkyScale;

varying vec2 vUv;

vec2 pull(vec2 p, vec2 c, float e, float core) {
  vec2 d = p - c;
  return e * d / sqrt(dot(d, d) + core * core);
}

void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(uAspect, 1.0);
  vec2 second = uLens + vec2(0.34, 0.12);
  vec2 a = pull(p, uLens, 0.42, 0.07) + pull(p, second, 0.13, 0.04);
  vec2 q = p - uPower * a;
  vec3 c = texture2D(uSky, q * uSkyScale + 0.5).rgb;
  // The mass itself, blue as everywhere in these scenes.
  float m = 0.16 / (0.16 + dot(p - uLens, p - uLens) * 1.9) + 0.35 * 0.03 / (0.03 + dot(p - second, p - second));
  c = c * 3.2 + vec3(0.12, 0.3, 1.0) * (0.24 * uPower * m * m);
  gl_FragColor = vec4(c, 1.0);
}
