#include <common>
#include <logdepthbuf_pars_fragment>

uniform float uK;
varying vec3 vColor;

void main() {
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(vColor * uK, 1.0);
}
