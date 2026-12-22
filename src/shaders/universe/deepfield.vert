varying vec3 vDir;

void main() {
  vDir = position;
  gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
}
