// Gaussian across the arm (its measured width), fading out at the ends of the measured segment.

#include <common>
#include <logdepthbuf_pars_fragment>

uniform vec3 uColor;
uniform float uIntensity;

varying vec2 vUv;

void main() {
  #include <logdepthbuf_fragment>
  float s = (vUv.y - 0.5) * 2.0;
  float across = exp(-2.5 * s * s);
  float along = smoothstep(0.0, 0.04, vUv.x) * smoothstep(1.0, 0.96, vUv.x);
  float a = across * along * uIntensity;
  if (a < 0.002) discard;
  gl_FragColor = vec4(uColor * a, 1.0);
}
