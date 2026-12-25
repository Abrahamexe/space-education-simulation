// The clouds, marched at half the size, laid into the picture.
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uDeck;
void main() {
  vec4 c = textureLod(uDeck, vUv, 0.0);
  fragColor = vec4(held(c.rgb / max(c.a, 1e-3) * opened()) * c.a, c.a);
}
