// The draped photograph: full resolution (plus the streamed full-size tiles up close), its own
// stars taken out (they are separate 3-D points), its sky level removed, fading out along its
// organic edge. As the veil: only the faint, smooth part of the light, a thin layer of gas in front.

#include <common>
#include <logdepthbuf_pars_fragment>

uniform sampler2D uMap;
uniform sampler2D uDetail;  // full-resolution window over part of the picture
uniform vec4 uDetailRect;   // its extent in picture uv: u0 v0 u1 v1
uniform float uDetailMix;
uniform sampler2D uEdge;    // the picture's footprint
uniform vec3 uSky;          // the photo's sky colour (linear), removed
uniform float uIntensity;
uniform float uVeil;        // 0: the surface, > 0: the veil's strength
uniform vec2 uFace;         // fade at grazing views: |cos| range

varying vec2 vUv;
varying vec3 vView;
varying vec3 vNormalV;

void main() {
  #include <logdepthbuf_fragment>
  vec3 v = normalize(-vView);
  float facing = smoothstep(uFace.x, uFace.y, abs(dot(v, normalize(vNormalV))));
  float a = clamp(texture2D(uEdge, vUv).r / 0.75, 0.0, 1.0) * facing;
  if (a < 0.002) discard;
  vec3 map;
  if (uVeil > 0.0) {
    map = textureLod(uMap, vUv, 5.0).rgb * uVeil;
  } else {
    map = texture2D(uMap, vUv).rgb;
    if (uDetailMix > 0.0) {
      vec2 d = (vUv - uDetailRect.xy) / (uDetailRect.zw - uDetailRect.xy);
      vec2 f = smoothstep(vec2(0.0), vec2(0.02), d) * smoothstep(vec2(0.0), vec2(0.02), 1.0 - d);
      map = mix(map, texture2D(uDetail, d).rgb, uDetailMix * f.x * f.y);
    }
    // A star is a point far brighter than the ring round it; gas is smooth: clamp each pixel to a
    // little above its surroundings' mean (the stars are drawn as points instead).
    vec2 px = 2.5 / vec2(textureSize(uMap, 0));
    vec3 ring = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float t = float(i) * 0.7853982;
      ring += texture2D(uMap, vUv + px * vec2(cos(t), sin(t))).rgb;
    }
    map = min(map, ring / 8.0 * 1.15 + 0.01);
  }
  map = max(map - 0.9 * uSky, vec3(0.0));
  vec3 c = map * uIntensity * a;
  if (!(max(c.r, max(c.g, c.b)) >= 0.0004)) discard;
  gl_FragColor = vec4(c, 1.0);
}
