varying vec3 vColor;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c) * 4.0;
  if (r2 >= 1.0) discard;
  gl_FragColor = vec4(vColor * (exp(-3.5 * r2) * (1.0 - r2)), 1.0);
}
