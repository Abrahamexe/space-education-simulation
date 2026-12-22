#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_planet>

uniform vec3 uCamLocal;
uniform vec3 uSunDirObj;
uniform float uFlattening;
uniform float uShow;

varying vec3 vNormalL;
varying vec3 vLocal;
varying vec3 vColor;
varying float vFade;

void main() {
  #include <logdepthbuf_fragment>
  float k = vFade * uShow;
  if (k < 0.01) discard;
  vec3 N = normalize(vNormalL);
  vec3 V = normalize(uCamLocal - vLocal);
  // Planet's shadow.
  vec3 ps = vec3(vLocal.x, vLocal.y / uFlattening, vLocal.z);
  vec3 ds = normalize(vec3(uSunDirObj.x, uSunDirObj.y / uFlattening, uSunDirObj.z));
  float b = dot(ps, ds);
  float lit = b < 0.0 ? smoothstep(0.985, 1.02, length(ps - ds * b)) : 1.0;
  float day = max(dot(N, uSunDirObj), 0.0);
  // Ice lets some light through, and its neighbours light the dark side.
  float glow = 0.16 + 0.5 * pow(max(dot(-V, uSunDirObj), 0.0), 5.0) * (1.0 - abs(dot(N, V)));
  vec3 col = vColor * uSunColor * uSunIntensity * (day * 0.72 + glow) * lit + vColor * uAmbient;
  gl_FragColor = vec4(col * k, k);
}
