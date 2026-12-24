// The survey round a picture in space (DSS2, scripts/fetch-context.mjs): the same sky, wider, so
// the picture continues into the real gas and dust round it. Only the gas light is added (the
// smooth floor under it, e.g. the Milky Way's own glow, was taken off), and with DUST the dark
// lanes dim what the scene draws behind. Gives way to the picture inside its outline and fades
// out towards its own edge.

#include <common>
#include <logdepthbuf_pars_fragment>

uniform sampler2D uCtx;    // gas light (or, with DUST, the dust map)
uniform sampler2D uEdge;   // the picture's footprint
uniform float uK;
uniform float uGain;       // the survey's level matched to the picture's
uniform float uSize;       // context width (object units)
uniform vec2 uCentre;      // context centre, local
uniform vec2 uWH;          // picture size
uniform vec2 uTurn;        // the picture's turn on the sky (cos, sin) times its true width
uniform vec2 uShift;       // where the picture's anchor lies in the survey (survey widths)
uniform vec2 uFacing;

varying vec2 vUv;
varying vec3 vView;
varying vec3 vNormalV;

void main() {
  #include <logdepthbuf_fragment>
  vec2 local = uCentre + (vUv - 0.5) * uSize;
  vec2 puv = local / uWH + 0.5;
  // Inside the picture where it actually shows (its organic edge), the picture.
  vec2 pq = abs(puv - 0.5) * 2.0;
  float frame = smoothstep(1.02, 0.72, pow(pow(pq.x, 4.0) + pow(pq.y, 4.0), 0.25));
  float shown = all(greaterThan(puv, vec2(0.0))) && all(lessThan(puv, vec2(1.0))) ? texture2D(uEdge, puv).r / 0.75 : 0.0;
  float inPhoto = frame * smoothstep(0.1, 0.8, shown);
  // The survey is north up: turn into it (and fade towards its own edge).
  vec2 o = vUv - 0.5;
  vec2 suv = vec2(o.x * uTurn.x - o.y * uTurn.y, o.x * uTurn.y + o.y * uTurn.x) + uShift + 0.5;
  vec2 q = max(abs(suv - 0.5), abs(o)) * 2.0;
  float w = smoothstep(1.0, 0.55, pow(pow(q.x, 4.0) + pow(q.y, 4.0), 0.25)) * (1.0 - inPhoto);
  vec3 v = normalize(-vView);
  w *= smoothstep(uFacing.x, uFacing.y, abs(dot(v, normalize(vNormalV)))) * uK;
  if (w < 0.003) discard;
#ifdef DUST
  // Multiplies what is already drawn by (1 - a).
  gl_FragColor = vec4(0.0, 0.0, 0.0, texture2D(uCtx, suv).r * 0.6 * w);
#else
#ifdef STARS
  // Round a galaxy the survey is our own stars: burnt-out cores with the telescope's cross, which
  // read as little diamonds. Taken soft, they are round points.
  vec3 c = textureLod(uCtx, suv, 3.2).rgb;
  c *= smoothstep(0.02, 0.5, max(c.r, max(c.g, c.b)));
#else
  vec3 c = texture2D(uCtx, suv).rgb;
#endif
  c = max(c - 0.02, 0.0) / 0.98;
  // Survey plates burn bright cores white: a soft knee, a little less colour.
  c = c / (1.0 + c);
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 0.85);
  gl_FragColor = vec4(c * uGain * w, 1.0);
#endif
}
