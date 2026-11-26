#include <common>
#include <logdepthbuf_pars_vertex>

varying vec2 vUv;
varying vec3 vWorld;

void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  w.xyz += uGalN * discWaveDz(w.xyz);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
}
