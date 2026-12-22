// Round clouds seen from outside: the column density along this pixel's line of sight, read from a
// table by how close the line passes to the centre. Four populations, one per channel.
uniform sampler2D uColumn;
uniform vec3 uCentre;
uniform float uRadius;
uniform vec3 uColors[4];
uniform vec4 uGain;
uniform float uSoftness;   // > 0: brightness by the log of the column

varying vec3 vWorld;

void main() {
  vec3 rd = normalize(vWorld - cameraPosition);
  vec3 oc = uCentre - cameraPosition;
  float t = dot(oc, rd);
  float b = length(oc - rd * t) / uRadius;
  if (b >= 1.0 || t < 0.0) discard;
  vec4 s = max(texture2D(uColumn, vec2(b, 0.5)), 0.0);
  s = log(1.0 + s * uSoftness) / log(1.0 + uSoftness) * uGain;
  s *= 1.0 - smoothstep(0.85, 1.0, b);
  vec3 c = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float v = s[i];
    // Denser parts turn paler, as in the matter field.
    c += mix(uColors[i], mix(uColors[i], vec3(1.0), 0.45), smoothstep(0.6, 1.5, v)) * v * sqrt(v);
  }
  if (!(max(c.r, max(c.g, c.b)) > 0.0)) discard;
  gl_FragColor = vec4(c, 1.0);
}
