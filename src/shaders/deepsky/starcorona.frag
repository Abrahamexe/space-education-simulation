// What surrounds a star, by its kind (star.frag): a red giant sheds its outer layers as lumpy gas and
// dust; active stars (sunlike, red dwarf) have a rayed corona with loops of gas rising from the edge;
// hot stars blow a thin fast wind; a white dwarf only shines. Additive, linear HDR.

#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_value>

uniform float uTime;
uniform vec3 uAxis;
uniform float uIntensity;
uniform float uPuff;       // a giant's clouds of shed gas (0: drawn elsewhere)
uniform float uFade;
uniform float uExtent;
uniform float uSwirl;
uniform float uBreath;
uniform float uSeed;
uniform float uSquash;     // polar / equatorial radius
uniform vec3 uTint;
uniform vec4 uBurst[2];    // flares as seen: direction (world), envelope

varying vec3 vOffset;
varying vec2 vPlane;

vec3 rotateAbout(vec3 v, vec3 k, float a) {
  float c = cos(a);
  float s = sin(a);
  return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}

void main() {
  #include <logdepthbuf_fragment>
  // Height above the edge of a star that may be flattened.
  vec3 o = vOffset + uAxis * dot(vOffset, uAxis) * (1.0 / uSquash - 1.0);
  float r = length(o);
  #if KIND == 0
  if (r < 0.95 || r > uExtent) discard;
#else
#if KIND == 3
  // Fast spinners are flattened: their glow reaches in to the limb wherever that lies.
  if (r < 0.87 || r > uExtent) discard;
#else
  if (r < 0.99 || r > uExtent) discard;
#endif
#endif
  float x = max(r - 1.0, 0.0);
  vec3 d = rotateAbout(o / r, uAxis, uSwirl);
  vFoot = 0.0;
  float edge = 1.0 - smoothstep(uExtent * 0.5, uExtent * 0.97, r);
  vec3 white = mix(uTint, vec3(1.0), 0.45);
  vec3 c = vec3(0.0);
  float flow = uTime * 0.02;

#if KIND == 0
  vec3 q = d * r;
  vec3 w = vWarp(d * 2.3 + uSeed - flow * 0.15, 2.3, 4);
  float shed = pow(vFbm(d * (1.7 + 0.5 * x) + w * 2.2 + uSeed, 2.0, 6), 1.7);
  c = uTint * exp(-x * 3.2) * (0.16 + 1.5 * shed);
  float puff = smoothstep(0.52, 0.76, vFbm(q * 1.5 + w * 2.6 + uSeed * 2.0 - d * flow * 0.4, 1.6, 7));
  c += uPuff * uTint * uTint * puff * exp(-x * 1.15) * smoothstep(0.03, 0.5, x) * 0.62;
#elif KIND == 1 || KIND == 2
#if KIND == 1
  float ray = pow(vFbm(d * 6.5 + uSeed, 6.5, 5), 2.0) * 2.2;
  c = white * (exp(-x * 24.0) * 0.5 + exp(-x * 4.2) * 0.075 * (0.35 + ray * 2.0));
  float gain = 0.55;
#else
  c = uTint * (exp(-x * 20.0) * 0.55 + exp(-x * 3.6) * 0.1);
  float gain = 0.8;
#endif
  // Rays of plasma streaming outwards, sharp near the star.
  float s = vRidge(d * 4.6 + uSeed + x * 0.3 - flow * 0.12, 4.6, 6);
  c += mix(uTint, white, 0.3) * exp(-x * 2.5) * pow(s, 2.6) * gain;
  // Prominences: arches of gas standing on the edge, each living for a minute or so.
  if (x < 0.55) {
    float an = atan(vPlane.y, vPlane.x);
    for (int i = 0; i < 6; i++) {
      float life = uTime / 70.0 + vHash(vec3(float(i), 1.0, uSeed));
      vec3 k = vHash3(vec3(float(i) * 1.7, floor(life), 2.0 + uSeed));
      float up = sin(3.14159265 * fract(life));
      float wd = 0.08 + 0.15 * k.y;
      float hh = (0.08 + 0.26 * k.z) * up + 1e-3;
      float da = mod(an - k.x * 6.2831853 + 3.14159265, 6.2831853) - 3.14159265;
      if (abs(da) > wd * 2.2) continue;
      vec3 pq = vec3(da * 9.0, x * 9.0, float(i) * 3.0 + life);
      float wv = (vFbm(pq + uTime * 0.03, 9.0, 5) - 0.5) * 0.9;
      float rl = length(vec2(da / wd, x / hh)) + wv;
      float st = pow(vRidge(vec3(rl * 8.0, da * 14.0 + k.x * 9.0, k.y * 9.0 - uTime * 0.05), 8.0, 5), 1.5);
      c += mix(uTint, vec3(1.0, 0.42, 0.24), 0.4) * (exp(-pow((rl - 1.0) / 0.22, 2.0)) * 1.7 + 0.3 * exp(-rl * rl * 1.5)) * st * up * gain * 1.9;
    }
  }
#elif KIND == 3
  float wind = vRidge(d * 7.0 + uSeed - x * 0.25 + flow * 0.1, 7.0, 5);
  c = white * (exp(-x * 11.0) * 0.5 + exp(-x * 2.4) * 0.07) + uTint * wind * wind * exp(-x * 1.9) * 0.1;
#elif KIND == 4
  c = white * (exp(-x * 6.0) * 0.6 + exp(-x * 1.9) * 0.08);
#else
  c = uTint * exp(-x * 14.0) * 0.12;
#endif

  // A flare near the edge throws light and gas out.
  for (int i = 0; i < 2; i++) {
    if (uBurst[i].w <= 0.0) continue;
    float a = acos(clamp(dot(o / r, normalize(uBurst[i].xyz)), -1.0, 1.0));
    c += white * exp(-a * a * 30.0 - x * 6.0) * uBurst[i].w * 0.7;
  }
  c *= uIntensity * uFade * uBreath * edge
#if KIND == 3
    * smoothstep(0.87, 1.0, r)
#endif
    ;
  if (!(max(c.r, max(c.g, c.b)) >= 0.0008)) discard;
  gl_FragColor = vec4(c, 1.0);
}
