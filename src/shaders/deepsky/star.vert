// A star's surface in the galaxy view (AnimatedStar.ts). A giant's is not round: its few huge cells
// push it out of shape, slowly.

#include <common>
#include <logdepthbuf_pars_vertex>
#include <space_value>

uniform float uTime;
uniform float uLump;
uniform float uSeed;

varying vec3 vP;
varying vec3 vNormalV;
varying vec3 vViewPos;

void main() {
  vP = position;
  vec3 q = position;
  if (uLump > 0.0) q *= 1.0 + uLump * 2.0 * (vFbm(position * 1.6 + uSeed + uTime * 0.006, 1.6, 3) - 0.5);
  vNormalV = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(q, 1.0);
  vViewPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
