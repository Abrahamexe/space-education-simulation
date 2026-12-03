// Heliosphere shell: faint where seen face-on, brighter along its limb,
// so the bubble reads as a boundary rather than a fog.

#include <common>
#include <logdepthbuf_pars_fragment>

uniform vec3 uColor;
uniform float uOpacity;

varying vec3 vNormal;
varying vec3 vView;

void main() {
  #include <logdepthbuf_fragment>
  float facing = abs(dot(normalize(vNormal), normalize(vView)));
  float rim = pow(1.0 - facing, 3.0);
  float a = uOpacity * (0.03 + rim);
  if (isnan(a) || !(a >= 0.002)) discard;
  gl_FragColor = vec4(uColor * a, 1.0);
}
