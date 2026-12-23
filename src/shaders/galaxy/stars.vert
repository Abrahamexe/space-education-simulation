// Galaxy-scale star particles. aSize is a physical size (pc): points shrink
// with distance; below one pixel they keep a 1 px footprint and lose
// brightness instead (no shimmer). Particles right next to the camera fade
// out so they never balloon into fake bright stars.

#include <common>
#include <logdepthbuf_pars_vertex>

uniform float uScale;      // device px per unit at distance 1
uniform float uMaxPx;
uniform float uMinPx;      // floor for marker points (0 for the field)
uniform float uBrightness;
uniform float uNearFade;   // pc
uniform float uLeast;      // light below this is not drawn (stars.frag)
uniform float uExposure;   // > 0: a long exposure for sub-pixel points (faint stars show, bright ones saturate)
#ifdef HAZE
uniform float uCloudPc;    // size of one particle's cloud of light (pc)
uniform float uGlow;       // its strength
uniform float uDesat;      // the colour, pulled towards grey
uniform float uSpreadPx;   // from this size on a cloud only spreads: its light no longer grows
#endif

attribute vec3 aColor;
attribute float aSize;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // Disc stars ride the warp / corrugation wave (offset added in view space: camera-relative).
  if (uWaveOn > 0.5) mv.xyz += (viewMatrix * vec4(uGalN * discWaveDz((modelMatrix * vec4(position, 1.0)).xyz), 0.0)).xyz;
  float d = max(-mv.z, 1e-6);
  float px = aSize * uScale / d;
  float alpha = uBrightness;
#ifdef HAZE
  // A halo of unresolved stars: each particle a soft cloud, the clouds merging into one glow (total
  // light kept: flux ~ alpha * px^2). Far away a cloud is a point: no smear wider than it really is.
  float flux = uBrightness * px * px * (px < 1.0 ? 1.0 : 0.26);
  px = clamp(uCloudPc * uScale / d, 1.5, 140.0);
  // Capped: a compact one seen from near by would saturate into a flat white disc.
  alpha = min(flux / (px * px * 0.26) * uGlow, 1.5);
  float spread = min(1.0, uSpreadPx / px);
  alpha *= spread * spread;
  // Clouds right next to the camera would be single big blobs: they fade out up close.
  alpha *= smoothstep(uCloudPc * 0.8, uCloudPc * 2.3, d);
  // Too faint to see: not drawn at all (a large sprite costs its whole area even when invisible).
  if (alpha < 0.0004) px = 0.0;
#else
  if (px < 1.0) {
    // Light ∝ px² (the star's flux). A long exposure lifts the faint end and saturates the bright end.
    alpha *= uExposure > 0.0 ? 1.0 - exp(-uExposure * px * px) : px * px;
    px = 1.0;
  }
  px = clamp(px, uMinPx, uMaxPx);
#endif
  // smoothstep(0, 0, x) is undefined in GLSL: NaN on some GPUs (NVIDIA),
  // which showed as black squares round black holes (S-stars, gas streams).
  if (uNearFade > 0.0) alpha *= smoothstep(uNearFade * 0.5, uNearFade, length(mv.xyz));
  gl_PointSize = px;
#ifdef HAZE
  vColor = mix(aColor, vec3(dot(aColor, vec3(0.3, 0.5, 0.2))), uDesat);
#else
  vColor = aColor;
#endif
  vAlpha = alpha;
  // Fainter than the fragment shader keeps: left out here, before it costs any pixels.
  gl_Position = alpha < uLeast ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
