uniform sampler2D uHeight;
uniform float uCol0;
uniform float uColStep;
uniform float uRowStep;
out float vCol;
out float vRow;
out vec3 vPos;
void main() {
  // Rings from the horizon inwards; the last one closes under the feet (as src/surface/Terrain.ts).
  float row = GH - 1.0 - (float(gl_InstanceID) + position.y) * uRowStep;
  float col = uCol0 + position.x * uColStep;
  float d = GD0 * exp((max(row, 0.0) + 0.5) / GH * GLOG);
  float t = textureLod(uHeight, vec2((mod(col, GW) + 0.5) / GW, (max(row, 0.0) + 0.5) / GH), 0.0).r;
  if (row < 0.0) { t = 0.0; d = 0.02; }
  float az = (col + 0.5) / GW * 6.283185307;
  vPos = vec3(d * sin(az), t * d - 1.7, -d * cos(az));
  vCol = col + 0.5;
  vRow = max(row, 0.0) + 0.5;
  gl_Position = projectionMatrix * viewMatrix * vec4(normalize(vPos) * 10.0, 1.0);
}
