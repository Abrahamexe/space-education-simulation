// Belt as points of light: what the belt looks like from afar, where each
// rock is far below a pixel. Fades out as the real rocks become resolvable,
// so the two layers hand over smoothly.

#include <common>
#include <logdepthbuf_pars_vertex>
#include <space_kepler>

uniform float uPointSize;     // CSS px
uniform float uPixelRatio;
uniform float uSizeBoost;
uniform float uViewportHalfHeight;   // device px
uniform float uTanHalfFov;
uniform float uDt;             // days since the CPU solve

attribute float aSize;         // diameter, km (position = centre at the epoch)
attribute vec3 aVelocity;      // scene units per day at the epoch
attribute vec3 aColor;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vec3 centre = position + aVelocity * uDt;
  vec4 mv = modelViewMatrix * vec4(centre, 1.0);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>

  // Apparent radius of the actual rock in device pixels.
  float r = sceneRadius(aSize) * uSizeBoost;
  float rPx = r / max(-mv.z, 1e-6) / uTanHalfFov * uViewportHalfHeight;
  vAlpha = 1.0 - smoothstep(0.6, 2.0, rPx);
  // The larger the body, the brighter and wider its point; the many small ones stay fine.
  float k = clamp(pow(aSize / 200.0, 0.75), 0.05, 1.5);
  gl_PointSize = (uPointSize + 2.2 * smoothstep(0.1, 1.2, k)) * uPixelRatio;
  vColor = aColor * (0.28 + 1.5 * k);
}
