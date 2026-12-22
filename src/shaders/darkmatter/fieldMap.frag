// Colours the matter field (field.vert): the look of the web-formation scene. Dark matter blue, gas
// from icy (cool) through violet to orange (hot), starlight warm white. Brightness follows the log of
// the column density, so filaments and cores both keep their detail. Adds the softened colour layer.
uniform sampler2D uField;   // R dark matter, G gas, B gas × tone, A stars
uniform sampler2D uSoft;
uniform float uSoftOn;
uniform vec2 uTexel;

varying vec2 vUv;

float level(float s) { return log(1.0 + 6.0 * max(s, 0.0)) / 4.8; }

void main() {
  vec4 f = texture2D(uField, vUv);

  float d = level(f.r);
  vec3 dm = mix(vec3(0.05, 0.11, 0.5), mix(vec3(0.16, 0.36, 1.0), vec3(0.5, 0.72, 1.0), smoothstep(0.65, 1.25, d)), smoothstep(0.1, 0.65, d));
  float g = level(f.g);
  // Where gas shines the dark matter steps back, else both would add up to a pale pink.
  vec3 c = dm * d * d * 1.1 / (1.0 + 1.6 * g * g);

  float t = f.b / max(f.g, 1e-5);
  vec3 gas = t < 0.5 ? mix(vec3(0.42, 0.8, 1.0), vec3(0.74, 0.3, 0.78), t * 2.0) : mix(vec3(0.74, 0.3, 0.78), vec3(1.0, 0.4, 0.2), t * 2.0 - 1.0);
  gas = mix(gas, mix(gas, vec3(1.0, 0.86, 0.7), 0.6), smoothstep(0.75, 1.4, g));
  c += gas * g * g * 0.9;

  float s = level(f.a);
  c += mix(vec3(1.0, 0.72, 0.46), vec3(1.0, 0.9, 0.76), smoothstep(0.2, 1.0, s)) * s * s;

  if (uSoftOn > 0.5) {
    vec3 b = texture2D(uSoft, vUv).rgb * 0.16;
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.0472;
      vec2 o = vec2(cos(a), sin(a)) * uTexel;
      b += (texture2D(uSoft, vUv + o * 1.4).rgb * 0.09 + texture2D(uSoft, vUv + o.yx * 3.0).rgb * 0.05);
    }
    c += b;
  }
  if (!(max(c.r, max(c.g, c.b)) > 0.0)) discard;
  gl_FragColor = vec4(c, 1.0);
}
