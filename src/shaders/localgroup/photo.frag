// Sky-subtracted galaxy photo, added to the scene; dimmed inside the X-ray lens (dark matter only).

uniform sampler2D uMap;
uniform float uOpacity;
uniform vec3 uLens;     // centre x, y and radius in device pixels
uniform float uLensOn;

varying vec2 vUv;

void main() {
  vec4 t = texture2D(uMap, vUv);
  float inLens = 0.0;
  if (uLensOn > 0.5) inLens = 1.0 - smoothstep(uLens.z - 1.5, uLens.z + 1.5, length(gl_FragCoord.xy - uLens.xy));
  vec3 c = t.rgb * uOpacity * mix(1.0, 0.06, inLens);
  if (!(max(c.r, max(c.g, c.b)) >= 0.002)) discard;
  gl_FragColor = vec4(c, 1.0);
}
