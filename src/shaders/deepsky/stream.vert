// Gas pulled off a star towards the hole beside it: a tube from the star's near side (L1), swinging
// sideways as it falls (Coriolis), into the rim of the disc.

#include <common>
#include <logdepthbuf_pars_vertex>

uniform vec3 uStart;
uniform vec3 uDir;
uniform vec3 uSide;
uniform vec3 uUp;
uniform float uLen;
uniform float uOuter;
uniform float uStarR;

varying float vS;
varying float vA;
varying vec3 vN;
varying vec3 vView;

vec3 path(float s) {
  return uStart + uDir * uLen * s + uSide * uOuter * 0.95 * sin(s * 2.6) * s;
}

void main() {
  float s = position.y + 0.5;
  vS = s;
  vA = atan(position.z, position.x);
  vec3 c = path(s);
  vec3 t = normalize(path(s + 0.01) - path(s - 0.01));
  vec3 b = normalize(cross(t, uUp));
  // Wide where it leaves the star, drawn out thin, spreading again as it strikes the disc.
  float r = uStarR * 0.42 * exp(-s * 5.5) + uOuter * (0.09 + 0.16 * smoothstep(0.75, 1.0, s));
  vec3 o = b * position.x * r + uUp * position.z * r * mix(1.0, 0.45, s);
  vN = normalize(normalMatrix * normalize(b * position.x + uUp * position.z));
  vec4 mv = modelViewMatrix * vec4(c + o, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
