#include <common>
#include <logdepthbuf_pars_fragment>

varying vec3 vColor;
varying float vAlpha;

void main() {
  #include <logdepthbuf_fragment>
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c) * 4.0;
#ifdef SOFT_GLOW
  // Soft clouds of light (and dust): the profile falls to exactly zero at the rim, so no edge shows.
  float a = vAlpha * max(exp(-r2 * 3.0) - 0.0498, 0.0) / 0.9502;
#else
  float a = vAlpha * exp(-r2 * 3.0) * step(r2, 1.0);
#endif
  if (isnan(a) || !(a >= 0.001)) discard;
  gl_FragColor = vec4(vColor * a, 1.0);
}
