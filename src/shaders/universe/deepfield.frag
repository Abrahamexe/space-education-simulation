// Far galaxies on the whole sky: a deep-field tile laid over the faces of a cube (equal angles),
// each copy turned its own way. The tile's border is empty, so there are no seams.
uniform sampler2D uMap;
uniform float uOpacity;
varying vec3 vDir;

float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }

void main() {
  vec3 d = normalize(vDir);
  vec3 a = abs(d);
  vec2 q;
  float face;
  if (a.x > a.y && a.x > a.z) { q = d.yz / a.x; face = d.x > 0.0 ? 0.0 : 1.0; }
  else if (a.y > a.z) { q = d.zx / a.y; face = d.y > 0.0 ? 2.0 : 3.0; }
  else { q = d.xy / a.z; face = d.z > 0.0 ? 4.0 : 5.0; }
  vec2 g = (atan(q) * 1.2732395 * 0.5 + 0.5) * 3.0;
  vec2 cell = min(floor(g), 2.0);
  vec2 f = g - cell;
  // One size of texel everywhere: the derivatives of the direction, not of the jumping uv.
  float px = length(fwidth(d)) * 0.7;
  float h = floor(hash(vec3(cell, face)) * 8.0);
  if (h >= 4.0) f.x = 1.0 - f.x;
  h = mod(h, 4.0);
  if (h > 2.5) f = vec2(f.y, 1.0 - f.x);
  else if (h > 1.5) f = 1.0 - f;
  else if (h > 0.5) f = vec2(1.0 - f.y, f.x);
  vec3 c = textureLod(uMap, f, max(0.0, log2(px * 3911.0))).rgb;
  // The brightest stay below the members in front.
  c = c * 0.9 / (1.0 + 5.0 * max(c.r, max(c.g, c.b)));
  gl_FragColor = vec4(c * uOpacity, 1.0);
}
