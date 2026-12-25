// The whole sky, small: for what the ground and the sea send back.
in vec2 vUv;
out vec4 fragColor;
void main() {
  float az = vUv.x * 2.0 * PI, el = vUv.y * vUv.y * PI * 0.5;
  fragColor = vec4(skyAt(vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el)), 1e9, 24, 0.5), 1.0);
}
