// Threads of gas streaming along the tube, denser towards its middle (the edge is seen at a slant).

#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_value>

uniform float uTime;
uniform vec3 uColor;

varying float vS;
varying float vA;
varying vec3 vN;
varying vec3 vView;

void main() {
  #include <logdepthbuf_fragment>
  float mid = pow(abs(dot(normalize(vN), normalize(-vView))), 2.0);
  vec3 q = vec3(cos(vA) * 1.6, vS * 9.0 - uTime * (0.5 + vS), sin(vA) * 1.6);
  float th = vRidge(q + (vNoise(q * 1.3) - 0.5) * 1.2, 0.0, 6);
  float ends = smoothstep(0.0, 0.05, vS) * (1.0 - smoothstep(0.88, 1.0, vS));
  vec3 c = mix(uColor, vec3(1.0, 0.92, 0.86), smoothstep(0.7, 1.0, vS) * 0.6);
  c *= mid * ends * (0.12 + 1.9 * th * th) * mix(0.55, 1.1, vS);
  if (!(max(c.r, max(c.g, c.b)) >= 0.0008)) discard;
  gl_FragColor = vec4(c, 1.0);
}
