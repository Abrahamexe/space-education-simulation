#include <common>
#include <logdepthbuf_pars_fragment>

uniform float uK;
varying vec3 vColor;

void main() {
  #include <logdepthbuf_fragment>
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float a = exp(-dot(d, d) * 3.5) - 0.03;
  if (a <= 0.0) discard;
  gl_FragColor = vec4(vColor * a * uK, 1.0);
}
