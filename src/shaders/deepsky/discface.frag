// A disc galaxy seen face on, worked out once from its tilted photograph (PhotoVolume.ts) and then read by
// the volume. Opened out to face on, a steep picture is drawn out along its minor axis: here it is smoothed
// as much along the major one, its round bulge is taken out of the disc, and the detail lost with that is
// modelled: arms, clusters and dust lanes wound up by the disc's turning.
// Output: light (rgb), dust (alpha). With EDGE the light is a factor on the picture turned about its axis.

precision highp sampler3D;

uniform sampler3D uN;
uniform sampler3D uFil;
uniform sampler2D uMap;
uniform vec3 uSky;
uniform vec2 uAnchor;
uniform float uAspect;
uniform vec3 uSeed;
uniform vec4 uDisc;
uniform vec2 uBody;
uniform float uSpan;        // half width of the map (picture widths)

varying vec2 vUv;

float lodBase;

vec3 photo(vec2 p, float lod) {
  vec2 uv = vec2(p.x, p.y * uAspect) + 0.5;
  vec2 e = smoothstep(vec2(0.5), vec2(0.44), abs(uv - 0.5));
  return max(textureLod(uMap, clamp(uv, 0.01, 0.99), lod + lodBase).rgb - 0.9 * uSky, 0.0) * e.x * e.y;
}

// The Milky Way's stars before it stand out of their surroundings: left out.
vec3 calm(vec2 p, float lod, float k) {
  return min(photo(p, lod), photo(p, 4.6) * k + 0.002);
}

vec2 turn(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

void main() {
  lodBase = log2(float(textureSize(uMap, 0).x) / 1024.0);
  vec2 P = (vUv - 0.5) * 2.0 * uSpan;
  float R = length(P);
#ifdef EDGE
  float extent = uBody.y;
  float lost = 1.0;
#else
  float extent = uBody.y;
  // How much of the detail the tilt has taken: none up to ~58 degrees, all of it past ~73.
  float lost = smoothstep(0.54, 0.3, uDisc.w);
#endif
  float r = R / extent;

  // Wound up: blobs of noise become trailing filaments, tighter further in.
  float wind = mix(0.8, 3.4, lost) * log(r + 0.09);
  vec2 q = turn(P, wind) / extent;
  vec3 at = vec3(q, 0.0) + uSeed;
  vec3 w = texture(uN, at * 0.9 + 0.31).xyz - 0.5;
  float big = smoothstep(0.34, 0.66, texture(uN, at * vec3(0.85, 0.85, 1.0) + w * 0.12).x);
  float two = 0.5 + 0.5 * cos(2.0 * (atan(q.y, q.x) + w.y * 1.6));
  float arm = clamp(0.62 * big + 0.5 * two * two, 0.0, 1.0);
  float thread = smoothstep(0.2, 0.7, texture(uFil, at * 2.1 + w * 0.2).x);
  float fine = smoothstep(0.25, 0.72, texture(uFil, vec3(P / extent * 4.6, 0.4) + uSeed + w * 0.25).x);
  float knot = smoothstep(0.62, 0.86, texture(uN, vec3(P / extent * 6.5, 0.7) + uSeed.zxy).x);
  // Lanes run along the inner side of the arms.
  vec2 q2 = turn(P, wind + 0.34) / extent;
  float lane = smoothstep(0.3, 0.72, texture(uFil, vec3(q2 * 1.9, 0.2) + uSeed + w * 0.22).x);
  float out1 = smoothstep(uBody.x * 1.2 / extent, uBody.x * 4.5 / extent + 0.08, r);

#ifdef EDGE
  vec3 light = mix(vec3(1.0), vec3(0.42) + vec3(0.8, 0.92, 1.12) * (0.9 * arm * (0.5 + thread)) + vec3(0.7, 0.85, 1.25) * knot * arm * 1.1, out1);
  float dust = out1 * smoothstep(1.0, 0.7, r) * (0.03 + 1.2 * lane * lane * lane * (0.2 + 1.2 * fine));
#else
  vec2 maj = uDisc.xy;
  vec2 k = maj * P.x + vec2(-maj.y, maj.x) * P.y * uDisc.w;
  float lod = mix(0.6 + 0.8 * log2(1.0 / uDisc.w), 3.2, lost);
  float wide = exp2(lod) / 1024.0 * (1.0 / uDisc.w - 1.0) * 1.15;
  vec3 sum = vec3(0.0);
  float n = 0.0;
  for (int i = -6; i <= 6; i++) {
    float t = float(i) / 3.0;
    float g = exp(-0.5 * t * t);
    sum += calm(uAnchor + k + maj * t * wide, lod, mix(4.0, 1.35, lost)) * g;
    n += g;
  }
  vec3 disc = sum / n;
  // The bulge is a ball: on the opened-out disc it would lie as a long bar. There the disc's own light at
  // this distance, read along the major axis, stands in.
  vec3 ring = 0.5 * (calm(uAnchor + maj * R, 4.0, 1.4) + calm(uAnchor - maj * R, 4.0, 1.4));
  float ball = lost * (1.0 - smoothstep(uBody.x * 1.6, uBody.x * 5.0, length(k)));
  // Along the minor axis a steep disc is also reddened and crowded: lean on the ring there.
  float side = lost * 0.45 * smoothstep(0.35, 1.0, abs(P.y) / max(R, 1e-4));
  disc = mix(disc, ring, clamp(ball + side * (1.0 - ball), 0.0, 1.0));

  float grey = dot(disc, vec3(0.34));
  vec3 young = mix(vec3(grey), disc, 0.55) * vec3(0.72, 0.92, 1.4);
  vec3 made = disc * (0.62 + 0.75 * arm + 0.3 * thread * arm) + young * arm * (0.8 * thread * fine + 2.0 * knot * thread);
  // Glowing hydrogen, a few knots along the arms.
  made += vec3(1.0, 0.3, 0.42) * grey * smoothstep(0.72, 0.9, texture(uN, vec3(P / extent * 9.0, 0.1) + uSeed.yzx).y) * arm * 1.3;
  vec3 light = mix(disc, made, lost * out1);

  vec3 around = photo(uAnchor + k, 5.2);
  float a0 = dot(around, vec3(0.34)) + 0.002;
  float seen = clamp((a0 - dot(photo(uAnchor + k, 2.4), vec3(0.34))) / a0 * 1.7 + 0.3, 0.0, 1.0);
  float dust = mix(seen, 0.08 + 1.05 * lane * lane * (0.4 + 0.9 * fine), lost) * smoothstep(uBody.x * 0.5, uBody.x * 1.8, R) * smoothstep(1.0, 0.55, r);
#endif
  if (isnan(light.r + light.g + light.b + dust)) { light = vec3(0.0); dust = 0.0; }
  gl_FragColor = vec4(light, dust);
}
