// Universe map: one point per galaxy. aSize is the galaxy's own size (Mpc),
// so near galaxies grow; below a pixel they keep 1 px and lose brightness.
// Cinematic: soft additive glow. Science (uCrisp = 1): small hard dots that
// never fall below uMinPx, so sparse structure stays readable.

#include <common>
#include <logdepthbuf_pars_vertex>

uniform float uScale;      // device px per unit at distance 1
uniform float uMinPx;
uniform float uMaxPx;
uniform float uBrightness;
uniform float uCrisp;      // 1: science dots (no halo)

attribute vec3 aColor;
attribute float aSize;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float d = max(-mv.z, 1e-6);
  float t = aSize * uScale / d;
  // The light it had as a dot (below a pixel: 1 px, dimmer), in px² units.
  float flux = t < 1.0 ? max(t, 0.18) : t * t;
  // Cinematic: that light spreads into a soft halo twice the galaxy's size (same total light).
  float halo = mix(2.0, 1.0, uCrisp);
  float px = max(t * halo, 1.0);
  float alpha = uBrightness * flux / (px * px);
  px = clamp(px, uMinPx, uMaxPx);
  // Right next to the camera a point would fill the view: fade it.
  alpha *= smoothstep(aSize * 2.0, aSize * 8.0, d);
  gl_PointSize = px;
  vColor = aColor;
  vAlpha = alpha;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
