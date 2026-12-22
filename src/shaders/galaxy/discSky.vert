uniform mat3 uToDisc;
varying vec3 vDir;

void main() {
  vDir = uToDisc * position;
  vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = c.xyww;
}
