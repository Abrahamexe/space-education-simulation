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
uniform float uExposure;   // > 0: a long exposure for sub-pixel points (faint stars show, bright ones saturate)
#ifdef SOFT_GLOW
uniform vec4 uFocusView;   // object in focus, view space; w = its depth
uniform float uFocusR;     // its radius (pc); 0: none
uniform float uSoftOn;     // 0 outside the disc (the picture carries it), 1 inside
uniform float uCloudPc;    // size of one particle's cloud of light (pc)
uniform float uGlow;       // glow strength behind the object
uniform float uMask;       // what is left of the glow inside the object's outline
uniform float uDesat;      // the backdrop's colour, pulled towards grey
#ifdef HAZE
uniform float uHazeOn;     // 0..1: every particle a soft cloud (halo light), not only behind the object
#endif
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
#ifdef SOFT_GLOW
  // Disc light seen from inside the Galaxy. Each particle stands for ~10^6 unresolved stars: behind
  // the object in focus it is drawn as a soft cloud twice the ~140 pc particle spacing, so the
  // clouds merge into one glow (total light kept: flux ~ alpha * px^2); in front of the object it
  // stays a sharp point (no haze over what you are looking at).
  float px0 = px;
  float flux = uBrightness * px0 * px0 * (px0 < 1.0 ? 1.0 : 0.26);
  float behindFocus = smoothstep(uFocusView.w * 0.9, uFocusView.w * 1.4, d);
#ifdef HAZE
  // A halo of unresolved stars: soft light all round, in front of the object as well.
  float behind = uHazeOn;
#else
  float behind = uSoftOn * behindFocus;
#endif
#ifdef HAZE
  // Far away a cloud is a point: no smear wider than it really is (no watercolour blots).
  float soft = clamp(uCloudPc * uScale / d, 1.5, 140.0);
#else
  float soft = clamp(uCloudPc * uScale / d, 6.0, 140.0);
#endif
  float sharp = clamp(max(px0, 1.0), uMinPx, uMaxPx);
  px = mix(sharp, soft, behind);
  alpha = mix(uBrightness * (px0 < 1.0 ? px0 * px0 : 1.0), flux / (px * px * 0.26) * uGlow, behind);
  // Clouds right next to the camera would be single big blobs: a backdrop fades out up close.
#ifdef HAZE
  alpha *= mix(1.0, smoothstep(uCloudPc * 0.8, uCloudPc * 2.3, d), behind);
#else
  alpha *= mix(1.0, smoothstep(250.0, 700.0, d), behind);
#endif
  // The object stands out against what lies behind it: the glow dims inside its outline.
  float sep = length(mv.xy / d - uFocusView.xy / uFocusView.w) * uFocusView.w;
#ifdef HAZE
  float maskK = behind * behindFocus;
#else
  float maskK = behind;
#endif
  alpha *= mix(1.0, mix(uMask, 1.0, smoothstep(uFocusR * 0.8, uFocusR * 1.7, sep)), maskK);
#ifdef ABSORB
  // Dust only darkens what lies behind the object, never the object or the foreground.
  // Near dust clouds would be big dark discs: dust reads as lanes only from a distance.
  alpha = min(alpha * behind * smoothstep(700.0, 1800.0, d), 0.9);
#endif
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
#ifdef SOFT_GLOW
  vColor = mix(aColor, vec3(dot(aColor, vec3(0.3, 0.5, 0.2))), uDesat * behind);
#else
  vColor = aColor;
#endif
  vAlpha = alpha;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
