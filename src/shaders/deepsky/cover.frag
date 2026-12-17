// What a picture in space hides of what lies behind it: the photograph
// already holds its own background stars, and dark dust blocks the rest.
// Multiplies what is already drawn by (1 − alpha); drawn before the slices.

#include <common>
#include <logdepthbuf_pars_fragment>

uniform sampler2D uCover;
uniform float uCoverAmount;
uniform float uOpaque;      // 1: the object in focus, fully opaque where the picture shows
uniform vec2 uFacing;

varying vec2 vUv;
varying vec3 vView;
varying vec3 vNormalV;

void main() {
  #include <logdepthbuf_fragment>
  vec3 v = normalize(-vView);
  float facing = smoothstep(uFacing.x, uFacing.y, abs(dot(v, normalize(vNormalV))));
  float c = texture2D(uCover, vUv).r;
  float a = mix(c, smoothstep(0.05, 0.5, c), uOpaque) * uCoverAmount * facing;
  if (a < 0.004) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}
