// Coma: the gas and dust round an active nucleus, as one camera-facing sprite. The gas glows green (carbon,
// C2) and turns bluish outwards; dust streams off the day side in curved jets and piles up in hoods
// before it, as in the drawings and pictures of the great comets. Where the jets start is made up.

#include <common>
#include <logdepthbuf_pars_fragment>

uniform vec3 uColor;         // the dust's light
uniform float uIntensity;

varying float vPx;
varying vec2 vSun;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}

void main() {
  #include <logdepthbuf_fragment>
  vec2 d = (gl_PointCoord - 0.5) * 2.0;
  float r = length(d);
  if (r > 1.0) discard;
  float edge = pow(1.0 - r, 2.0);
  // From beside the nucleus the coma is thin air round everything.
  float close = smoothstep(500.0, 1000.0, vPx);
  float core = exp(-r * r * 900.0) * 1.6 * (1.0 - close);
  vec3 gas = mix(vec3(0.35, 0.95, 0.72), vec3(0.5, 0.75, 1.0), smoothstep(0.1, 0.9, r));
  vec3 c = gas * 0.034 / (r + 0.05) * edge + uColor * (core + 0.011 / (r + 0.03) * edge);

  float angle = atan(d.y, d.x);
  float toSun = atan(vSun.y, vSun.x);
  float jets = 0.0;
  for (int i = 0; i < 5; i++) {
    float k = float(i) - 2.0;
    float at = toSun + k * 0.42 + 0.12 * sin(k * 5.0) + r * k * 0.9;
    float off = abs(mod(angle - at + PI, PI2) - PI);
    float width = 0.09 + 0.25 * r;
    jets += exp(-off * off / (width * width)) * (0.55 + 0.45 * sin(k * 2.7 + 1.0));
  }
  float grain = 0.75 + 0.5 * noise(vec2(angle * 9.0, r * 9.0));
  c += mix(uColor, vec3(0.6, 0.95, 0.85), smoothstep(0.0, 0.5, r)) * jets * exp(-r * 7.0) * 0.34 * grain;

  float day = max(dot(normalize(d + 1e-5), vSun), 0.0);
  float hood = 0.0;
  for (int i = 1; i < 4; i++) {
    float R = 0.12 * float(i) + 0.02;
    float w = (r - R * (1.25 - 0.35 * day)) / (0.014 * float(i));
    hood += exp(-w * w) / float(i);
  }
  c += vec3(0.9, 0.95, 1.0) * hood * smoothstep(0.1, 0.9, day) * 0.09;
  gl_FragColor = vec4(c * uIntensity * mix(1.0, 0.12, close), 1.0);
}
