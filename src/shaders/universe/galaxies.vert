// Universe map: one point per galaxy. aSize is the galaxy's own size (Mpc),
// so near galaxies grow; below a pixel they keep 1 px and lose brightness.
// Cinematic: soft additive glow. Science (uCrisp = 1): small hard dots that
// never fall below uMinPx, so sparse structure stays readable.
// SHAPES: catalogue galaxies near enough to have a form are drawn as galaxies (a few times enlarged).

#include <common>
#include <logdepthbuf_pars_vertex>

uniform float uScale;      // device px per unit at distance 1
uniform float uMinPx;
uniform float uMaxPx;
uniform float uBrightness;
uniform float uOwnMin;     // 0..1: how much of each point's own least size counts
uniform float uCrisp;      // 1: science dots (no halo)

attribute vec3 aColor;
attribute float aSize;
attribute float aMinPx;    // least size on screen (device px); 0 where the layer has none

varying vec3 vColor;
varying float vAlpha;

#ifdef SHAPES
attribute vec4 aShape;     // the disc's axis (unit), picture (0..4; below 0: elliptical, −flattening)
varying vec3 vE1;          // the disc's own frame, seen by the camera: two directions in it and its axis
varying vec3 vE2;
varying vec3 vAxis;
varying float vPic;
varying float vPx;
varying float vForm;       // 0 a dot of light, 1 a galaxy
varying float vFormAlpha;
#endif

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
  px = max(px, aMinPx * uOwnMin);
  // Right next to the camera a point would fill the view: fade it.
  float near = smoothstep(aSize * 2.0, aSize * 8.0, d);
  alpha *= near;
#ifdef SHAPES
  // Elliptical galaxies fade out slowly: their picture reaches further.
  float form = t * (aShape.w < 0.0 ? 16.0 : 9.4);
  vForm = smoothstep(5.0, 10.0, form) * (1.0 - uCrisp);
  vFormAlpha = min(1.0, pow(15.0 / d, 1.1)) * min(uBrightness, 1.4) * smoothstep(aSize * 9.0, aSize * 26.0, d);
  if (vForm > 0.0) px = mix(px, min(form, 300.0), step(0.001, vForm));
  // Fixed in space: going round a galaxy shows it from the front, tilted, then edge-on.
  mat3 mv3 = mat3(modelViewMatrix);
  vec3 e1 = normalize(cross(aShape.xyz, abs(aShape.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  // The camera's own axes turn to the line of sight, so that galaxies off the middle are right too.
  vec3 w = -mv.xyz / d;
  w = normalize(w);
  vec3 u = normalize(cross(vec3(0.0, 1.0, 0.0), w));
  mat3 look = transpose(mat3(u, cross(w, u), w));
  vE1 = look * normalize(mv3 * e1);
  vE2 = look * normalize(mv3 * cross(aShape.xyz, e1));
  vAxis = look * normalize(mv3 * aShape.xyz);
  vPic = aShape.w;
  vPx = px;
#endif
  gl_PointSize = px;
  vColor = aColor;
  vAlpha = alpha;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
