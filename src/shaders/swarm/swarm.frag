#include <common>
#include <logdepthbuf_pars_fragment>

varying vec3 vColor;
varying float vAlpha;
varying float vRing;

void main() {
  #include <logdepthbuf_fragment>
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = length(c);
  float a = vRing > 0.5
    ? max(1.0 - smoothstep(0.22, 0.34, r), smoothstep(0.68, 0.78, r) * (1.0 - smoothstep(0.86, 0.98, r)))
    : 1.0 - smoothstep(0.55, 1.0, r);
  a *= vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}
