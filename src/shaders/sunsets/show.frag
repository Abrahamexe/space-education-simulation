// The sky at full size: its light, the stars, the rings, the worlds in it and the suns.
in vec2 vUv;
out vec4 fragColor;
uniform mat3 uLook;
uniform vec2 uLens;
uniform vec2 uShift;
uniform float uEye;
uniform vec3 uTint[16];       // red, green and blue of each wavelength, for each sun
mat4x3 tintA(int i) { return mat4x3(uTint[i * 8], uTint[i * 8 + 1], uTint[i * 8 + 2], uTint[i * 8 + 3]); }
mat4x3 tintB(int i) { return mat4x3(uTint[i * 8 + 4], uTint[i * 8 + 5], uTint[i * 8 + 6], uTint[i * 8 + 7]); }
uniform sampler2D uStars;
uniform sampler2D uGlow;
uniform float uStarGain;
uniform mat3 uToStars;       // to galactic directions
uniform vec4 uBodies[7];     // direction, half width (rad)
uniform vec4 uBodyLight[7];  // towards their sun, and how much light they send back
uniform int uBodyN;
uniform sampler2D uBodyMap;
uniform float uBodyMapOn;
uniform vec3 uBodyUp;
uniform sampler2D uRing;
uniform vec4 uPole;          // the rings' axis; 1 if there are rings
uniform vec2 uRingFrom;      // their edges (km)
uniform float uHorizon;      // sine of the lowest direction drawn
uniform float uTime;
float speckle(vec2 p) { return grain(p).x * 0.5 + grain(p * 2.3 + 4.0).x * 0.3 + grain(p * 5.1 + 9.0).x * 0.2; }
/** Sunlit faces in a dark sky are looked at by themselves: held where they can still be made out. */
float faced(float full) { return min(1.0, 0.95 / max(full * uPre * opened(), 1e-9)); }
vec3 toEye(Eight e, int i) { return max(tintA(i) * e.a + tintB(i) * e.b, vec3(0.0)); }
void main() {
  vec3 d = normalize(uLook * vec3((vUv * 2.0 - 1.0 + uShift) * uLens, -1.0));
  if (d.y < uHorizon) { fragColor = shown(textureLod(uSky, vUv, 0.0).rgb); return; }
  float spread = max(length(dFdx(d)), length(dFdy(d)));
  vec3 clear = toEye(reach(uEye, max(d.y, edge(uEye) + 1e-4), 1e-4), 0);
  vec3 behind = vec3(0.0);
  float cover = 0.0;
  // Rings: a flat sheet round the world, lit by the star, crossed by the world's shadow.
  if (uPole.w > 0.5) {
    float r0 = uR + uEye;
    float den = dot(d, uPole.xyz), t = -r0 * uPole.y / den;
    if (abs(den) > 1e-4 && t > 0.0) {
      vec3 q = vec3(0.0, r0, 0.0) + d * t;
      float x = (length(q) - uRingFrom.x) / (uRingFrom.y - uRingFrom.x);
      if (x > 0.0 && x < 1.0) {
        vec4 c = textureLod(uRing, vec2(x, 0.5), clamp(log2(spread * t / (uRingFrom.y - uRingFrom.x) * 8192.0), 0.0, 9.0));
        float a = dot(q, uStarAt[0]);
        float dark = a < 0.0 ? smoothstep(-0.004, 0.004, length(q - uStarAt[0] * a) / uR - 1.0) : 1.0;
        // Seen from the lit side; ice throws back about half.
        behind += c.rgb * c.a * dark * 0.75 / PI * clear * uPre * faced(0.24);
        cover = max(cover, c.a);
      }
    }
  }
  for (int i = 0; i < uBodyN; i++) {
    vec4 b = uBodies[i];
    float w = max(b.w, spread * 0.75);
    float c = dot(d, b.xyz);
    if (c < cos(w * 1.1)) continue;
    vec3 side = normalize(uBodyUp - b.xyz * dot(uBodyUp, b.xyz)), across = cross(b.xyz, side);
    vec2 p = vec2(dot(d, across), dot(d, side)) / sin(w);
    float r2 = dot(p, p);
    float in_ = 1.0 - smoothstep(1.0 - 2.0 * spread / w, 1.0, sqrt(r2));
    if (in_ <= 0.0) continue;
    vec3 n = p.x * across + p.y * side - b.xyz * sqrt(max(0.0, 1.0 - r2));
    float lit = smoothstep(-0.03, 0.12, dot(n, uBodyLight[i].xyz)) * max(dot(n, uBodyLight[i].xyz), 0.0);
    vec3 alb = vec3(0.7 + 0.6 * (speckle(n.xy * 3.0 + n.z * 2.0 + float(i) * 13.0) - 0.5));
    if (i == 0 && uBodyMapOn > 0.5) {
      vec2 uv = vec2(0.5 + atan(p.x, sqrt(max(0.0, 1.0 - r2))) / (2.0 * PI), 0.5 + asin(clamp(p.y, -1.0, 1.0)) / PI);
      alb = textureLod(uBodyMap, uv, clamp(log2(spread / b.w * 650.0), 0.0, 8.0)).rgb * 1.6;
    }
    vec3 lightOf = alb * lit * uBodyLight[i].w / PI * clear * uPre * (b.w * b.w) / (w * w) * (i == 0 && uBodyMapOn > 0.5 ? faced(uBodyLight[i].w / PI) : 1.0);
    behind = mix(behind, lightOf, in_);
    cover = max(cover, in_);
  }
  // Stars where nothing stands before them.
  if (cover < 0.99) {
    vec3 g = normalize(uToStars * d);
    vec2 uv = vec2(0.5 - atan(g.y, g.x) / (2.0 * PI), 0.5 + asin(clamp(g.z, -1.0, 1.0)) / PI);
    float lod = clamp(log2(spread * 8192.0 / (2.0 * PI)), 0.0, 9.0);
    vec3 c = textureLod(uStars, uv, lod).rgb;
    vec3 s = c * smoothstep(0.03, 0.3, max(c.r, max(c.g, c.b))) * 2.6;
    vec3 m = pow(textureLod(uGlow, vec2(uv.x, 1.0 - uv.y), max(lod - 1.0, 0.0)).rgb, vec3(1.0 / 2.2));
    m = max(m - vec3(0.04), vec3(0.0));
    behind += (s + m * m * 0.35) * uStarGain * clear * uPre * (1.0 - cover);
  }
  vec3 c = textureLod(uSky, vUv, 0.0).rgb + behind;
  float disc = 0.0;
  for (int i = 0; i < uSuns; i++) {
    float w = max(uWide[i], spread);
    float a = acos(clamp(dot(d, uStarAt[i]), -1.0, 1.0)) / w;
    if (uWide[i] < 0.01) a = length(cross(d, uStarAt[i])) / w + (dot(d, uStarAt[i]) < 0.0 ? 9.0 : 0.0);
    float in_ = 1.0 - smoothstep(1.0 - min(1.0, 1.5 * spread / w), 1.0 + 1e-4, a);
    if (in_ <= 0.0) continue;
    float mu = sqrt(max(0.0, 1.0 - a * a));
    float limb = (1.0 - 0.62 * (1.0 - mu)) / 0.793;
    if (uWide[i] > 0.012) {
      vec3 e1 = normalize(cross(uStarAt[i], vec3(0.0, 1.0, 0.0))), e2 = cross(e1, uStarAt[i]);
      vec2 p = vec2(dot(d, e1), dot(d, e2)) / w / (0.5 + 0.5 * mu);
      float cell = grain(p * 90.0 + uTime * 0.13).x * 0.6 + grain(p * 190.0 - uTime * 0.2).x * 0.4;
      // Cool stars carry spots; only they have wide faces and dim light.
      float spot = uWide[i] < 0.1 ? smoothstep(0.62, 0.86, grain(p * 5.2 + 7.0).x * 0.7 + grain(p * 11.0).x * 0.3) : 0.0;
      limb *= (0.93 + 0.14 * cell) * (1.0 - 0.5 * spot);
    }
    if (uWide[i] > 0.1) limb *= 1.0 - 0.35 * pow(a, 6.0);
    vec3 face = toEye(reach(uEye, max(d.y, edge(uEye) + 1e-4), 1e-4), i) / (PI * w * w) * limb * uPre;
    c = mix(c, c + face, in_);
    if (uWide[i] > 0.012) disc = in_ * limb;
  }
  fragColor = shown(c);
  // Never darker than the sky in front of it.
  float sky = dot(shown(textureLod(uSky, vUv, 0.0).rgb).rgb, vec3(0.2126, 0.7152, 0.0722));
  // A wide star is looked at, not into: held where its face can still be seen.
  if (disc > 0.0) {
    float l = dot(fragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    fragColor.rgb *= mix(1.0, min(1.0, max(sky * 1.02, 2.1 * disc * disc) / max(l, 1e-6)), smoothstep(0.0, 0.3, disc));
  }
}
