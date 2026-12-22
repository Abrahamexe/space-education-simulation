// Coma sprite at the nucleus; size given in scene units, projected to px.

#include <common>
#include <logdepthbuf_pars_vertex>

uniform vec3 uNucleus;
uniform vec3 uAntiSun;
uniform float uRadius;       // scene units
uniform float uProjScale;

varying float vPx;
varying vec2 vSun;           // towards the Sun on the sprite (y down), shorter the more it points at us

void main() {
  vec4 mv = modelViewMatrix * vec4(uNucleus, 1.0);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
  vPx = clamp(uRadius * 2.0 / max(-mv.z, 1e-6) * uProjScale, 2.0, 1024.0);
  gl_PointSize = vPx;
  vec3 s = -(viewMatrix * vec4(uAntiSun, 0.0)).xyz;
  vSun = normalize(vec2(s.x, -s.y) + 1e-5) * min(1.0, length(s.xy) + 0.2);
}
