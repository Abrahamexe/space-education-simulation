#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_value>
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
#if KIND == 0
  float r = sqrt(r2);
  float a = exp(-r2 * 26.0) * 2.2 + exp(-r2 * 5.0) * 0.16 * (1.0 - r);
  vec3 c = mix(vColor, vec3(1.0), exp(-r2 * 40.0)) * a;
#else
  // A ragged bubble: its edge, where the gas is just being torn apart, shines most.
  vec3 n = vec3(q, sqrt(1.0 - r2));
  vFoot = 0.0;
  float w = vFbm(n * 2.2 + vSeed * 40.0, 1.0, 4) - 0.5;
  float r = sqrt(r2) * (1.0 + 1.3 * w);
  float rim = exp(-pow((r - 0.62) / 0.16, 2.0)) * (0.3 + 1.5 * vFbm(n * 5.0 + vSeed * 90.0, 1.0, 3));
  float a = (0.055 * rim + 0.035 * (1.0 - smoothstep(0.5, 0.9, r))) * (1.0 - smoothstep(0.55, 1.0, sqrt(r2)));
  vec3 c = mix(vColor, vec3(0.45, 0.6, 1.0), 1.0 - smoothstep(0.3, 0.8, r)) * a;
#endif
  gl_FragColor = vec4(c * vAlpha, 1.0);
}
