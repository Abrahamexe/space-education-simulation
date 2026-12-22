// Cosmic-web time-lapse, galaxies: they ride the same flow and light up at their formation time.

#include <common>
#include <logdepthbuf_pars_vertex>

uniform float uD;
uniform float uA;
uniform float uScale;
uniform float uUnit;      // scene units per Mpc
uniform float uBrightness;
uniform float uSlab;
uniform float uBox;

attribute vec3 aPsi;
attribute float aForm;
attribute float aLum;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vec3 p = position + uD * aPsi;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float d = max(-mv.z / uUnit, 1e-3);
  float on = smoothstep(aForm, aForm * 1.35, uA);
  // Brightest and bluest when young (the quasar era), then settling to a warm white.
  float young = 1.0 - smoothstep(aForm * 1.3, aForm * 3.0, uA);
  vColor = mix(vec3(1.0, 0.86, 0.66), vec3(0.72, 0.84, 1.0), young) * (1.0 + 1.6 * young);
  float r = (uSlab > 0.0 ? length(p.xy) : length(p)) / (0.5 * uBox);
  float field = 1.0 - smoothstep(0.72, 1.0, r);
  if (uSlab > 0.0) field *= 1.0 - smoothstep(uSlab * 0.8, uSlab, abs(p.z));
  vAlpha = on * uBrightness * field * min(aLum, 1.6);
  float px = clamp((0.55 + 0.75 * aLum) * uScale / d, 1.6, 26.0);
  gl_PointSize = px;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
