#include <common>
#include <logdepthbuf_pars_fragment>

varying vec3 vColor;
varying float vAlpha;

void main() {
  #include <logdepthbuf_fragment>
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c) * 4.0;
  // Falls to exactly zero at the rim: no disc edges where large soft sprites overlap.
  float a = vAlpha * max(exp(-r2 * 2.5) - 0.0821, 0.0) / 0.9179;
  if (isnan(a) || !(a >= 0.002)) discard;
  gl_FragColor = vec4(vColor * a, 1.0);
}
