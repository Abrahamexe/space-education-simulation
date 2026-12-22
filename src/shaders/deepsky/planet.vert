#include <common>
#include <logdepthbuf_pars_vertex>

varying vec3 vP;

void main() {
  vP = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
