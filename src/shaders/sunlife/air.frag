// The air round the future Earth: a thin glowing rim, blue today, white with steam, gone in the end. Additive.
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSunV;
uniform float uSunSin;
uniform vec3 uSunCol;
uniform vec3 uAir;
uniform float uThick;     // 1 as today
uniform float uRim;       // radius of this shell over the ground's
uniform vec3 uCentre;     // the globe's middle, view space, in its own radii
varying vec3 vObj;
varying vec3 vN;
varying vec3 vView;
void main() {
  #include <logdepthbuf_fragment>
  vec3 d = normalize(vView);
  float b = length(cross(uCentre, d));
  float along = dot(uCentre, d);
  vec3 q = normalize(d * along - uCentre + d * 0.0);
  float h = max(b - 1.0, 0.0) / (uRim - 1.0);
  float g = exp(-h * 5.2) * (1.0 - smoothstep(0.75, 1.0, h));
  // Over the globe itself only a thin veil towards the edge.
  if (b < 1.0) { q = normalize(d * (along - sqrt(max(1.0 - b * b, 0.0))) - uCentre); g = pow(b, 9.0) * 0.55 + 0.05; }
  float c = dot(q, uSunV);
  float s = max(uSunSin, 0.12);
  float day = smoothstep(-s, s + 0.25, c);
  vec3 low = mix(uAir, vec3(1.0, 0.45, 0.2) * 0.7, exp(-pow((c + 0.02) / (0.11 + 0.5 * uSunSin), 2.0)) * 0.6);
  vec3 col = low * uSunCol * g * day * uThick * 1.25;
  if (!(max(col.r, max(col.g, col.b)) >= 0.0015)) discard;
  gl_FragColor = vec4(col, 1.0);
}
