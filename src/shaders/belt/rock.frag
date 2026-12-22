// Belt rocks — regolith lighting from the Sun with a soft terminator.

#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_planet>
#include <space_value>

varying vec3 vNormalW;
varying vec3 vPosW;
varying vec3 vColor;
varying vec3 vRock;

void main() {
  #include <logdepthbuf_fragment>
  vec3 N = normalize(vNormalW);
  // Close up: pits and rubble.
  vFoot = length(fwidth(vRock));
  float near = 1.0 - smoothstep(0.03, 0.12, vFoot);
  vec3 col0 = vColor;
  if (near > 0.01) {
    float n = vFbm(vRock * 5.0, 5.0, 5);
    vec3 dx = dFdx(vPosW);
    vec3 dy = dFdy(vPosW);
    vec3 g = (cross(dy, N) * dFdx(n) + cross(N, dx) * dFdy(n)) / max(abs(dot(dx, cross(dy, N))), 1e-20);
    N = normalize(N - g * length(dx) / max(vFoot, 1e-5) * 0.8 * near);
    col0 *= 1.0 + (n - 0.5) * 0.7 * near;
  }
  vec3 L = normalize(uSunPosW - vPosW);
  vec3 V = normalize(cameraPosition - vPosW);
  float light = regolith(dot(N, L), dot(N, V), 0.6) * softTerminator(dot(N, L), 0.05);
  vec3 col = col0 * (uSunColor * uSunIntensity * light + uAmbient * 2.0);
  gl_FragColor = vec4(col, 1.0);
}
