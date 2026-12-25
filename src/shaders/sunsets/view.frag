// The sky over the picture, at a fraction of its size.
in vec2 vUv;
out vec4 fragColor;
uniform mat3 uLook;
uniform vec2 uLens;
uniform vec2 uShift;
void main() {
  vec3 d = normalize(uLook * vec3((vUv * 2.0 - 1.0 + uShift) * uLens, -1.0));
  // Below the horizon the horizon goes on: it is what far ground fades into.
  float e = edge(uEye);
  if (d.y < e + 2e-4) d = normalize(vec3(d.xz / max(length(d.xz), 1e-5) * sqrt(1.0 - e * e), e + 2e-4).xzy);
  fragColor = vec4(skyAt(d, 1e9, 36, 0.5), 1.0);
}
