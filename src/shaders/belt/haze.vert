// The belt's unseen small bodies as a faint glow: a wide, soft patch of light round each of the larger ones.
#include <common>
#include <logdepthbuf_pars_vertex>
#include <space_kepler>

uniform float uDt;
uniform float uAu;                    // patch radius, distances from the Sun
uniform float uViewportHalfHeight;    // device px
uniform float uTanHalfFov;

attribute vec3 aVelocity;
attribute vec3 aColor;

varying vec3 vColor;

void main() {
  vec4 mv = modelViewMatrix * vec4(position + aVelocity * uDt, 1.0);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
  float R = length(position);
  // The map of distances is a power law: a patch keeps its share of the distance.
  float px = R * uAu / max(-mv.z, 1e-6) / uTanHalfFov * uViewportHalfHeight * 2.0;
  gl_PointSize = clamp(px, 1.0, 420.0);
  // From within there is no glow: the belt is empty space.
  vColor = aColor * smoothstep(0.25, 0.9, -mv.z / R) * min(1.0, px / 14.0) * (1.0 - smoothstep(260.0, 420.0, px));
  // A patch without light costs as much fill as a bright one: off the screen with it.
  if (max(vColor.r, max(vColor.g, vColor.b)) <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
