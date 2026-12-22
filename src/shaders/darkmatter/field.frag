varying vec4 vSum;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c) * 4.0;
  if (r2 >= 1.0) discard;
  gl_FragColor = vSum * (exp(-3.0 * r2) * (1.0 - r2) * (1.0 - r2));
}
