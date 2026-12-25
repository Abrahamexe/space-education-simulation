uniform sampler2D uBack;
uniform sampler2D uFront;
uniform float uExposure;
uniform vec2 uPx;
uniform vec3 uRight; uniform vec3 uTop; uniform vec3 uAhead; uniform vec2 uLens; uniform vec2 uShift;
uniform float uInside;
uniform sampler2D uBand; // today's Milky Way, photographed from here
uniform float uBandOn;
uniform mat3 uToBand;
varying vec2 vP;
varying float vEye;

float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }

/** Four samples round the point smooth the steps of the small copies. */
vec4 soft(sampler2D t, vec2 uv, float lod) {
  vec2 o = uPx * exp2(lod) * 0.5;
  return 0.25 * (textureLod(t, uv + o, lod) + textureLod(t, uv - o, lod) + textureLod(t, uv + vec2(o.x, -o.y), lod) + textureLod(t, uv + vec2(-o.x, o.y), lod));
}

/** Points of light on the sky, `n` cells to its side: far galaxies from outside, near stars from within. */
vec3 far(vec3 d, float n, float share, float size) {
  vec3 a = abs(d);
  vec3 q = a.x > a.y && a.x > a.z ? vec3(d.yz / a.x, d.x > 0.0 ? 1.0 : 2.0) : a.y > a.z ? vec3(d.xz / a.y, d.y > 0.0 ? 3.0 : 4.0) : vec3(d.xy / a.z, d.z > 0.0 ? 5.0 : 6.0);
  vec2 g = q.xy * n;
  vec2 c = floor(g);
  vec3 k = vec3(c, q.z * 31.0 + n);
  float on = hash(k);
  if (on > share) return vec3(0.0);
  vec2 at = 0.2 + 0.6 * vec2(hash(k + 3.1), hash(k + 7.7));
  vec2 o = fract(g) - at;
  float ang = hash(k + 5.3) * 6.283;
  o = vec2(cos(ang) * o.x + sin(ang) * o.y, cos(ang) * o.y - sin(ang) * o.x);
  if (uInside < 0.5) o.y *= 1.0 + 2.2 * hash(k + 9.9);
  // At least a pixel wide.
  float px = length(dFdx(d)) * n;
  px = min(px, 0.2);
  float s = max(size * (0.4 + hash(k + 1.7)), px * 0.8);
  float m = hash(k + 2.9);
  float light = uInside > 0.5 ? 0.03 + 0.9 * pow(m, 9.0) : 0.25 * m * m * m;
  vec3 tint = mix(vec3(1.0, 0.76, 0.56), vec3(0.72, 0.84, 1.0), hash(k + 4.4));
  return tint * light * exp(-dot(o, o) / (s * s));
}

void main() {
  vec2 uv = vP * 0.5 + 0.5;
  float open = uExposure * vEye;
  vec4 back = 0.42 * texture2D(uBack, uv) + 0.34 * soft(uBack, uv, 1.0) + 0.16 * soft(uBack, uv, 2.5) + 0.08 * soft(uBack, uv, 4.5);
  vec4 front = 0.42 * texture2D(uFront, uv) + 0.34 * soft(uFront, uv, 1.0) + 0.16 * soft(uFront, uv, 2.5) + 0.08 * soft(uFront, uv, 4.5);
  vec2 q = vP + uShift;
  vec3 d = normalize(uAhead + uRight * q.x * uLens.x + uTop * q.y * uLens.y);
  vec3 sky = uInside > 0.5 ? far(d, 90.0, 0.55, 0.05) + far(d, 38.0, 0.35, 0.03) * 2.0 : far(d, 46.0, 0.22, 0.05) + far(d, 110.0, 0.2, 0.06) * 0.5;
  if (uBandOn > 0.001) {
    vec3 g = normalize(uToBand * d);
    float spread = max(length(dFdx(d)), length(dFdy(d)));
    float lod = clamp(log2(spread * 4096.0 / 6.2832), 0.0, 8.0);
    vec2 at = vec2(0.5 - atan(g.y, g.x) / 6.2831853, 0.5 - asin(clamp(g.z, -1.0, 1.0)) / 3.14159265);
    vec3 b = pow(textureLod(uBand, at, lod).rgb, vec3(1.0 / 2.2));
    b = max(b - vec3(0.03), vec3(0.0));
    b *= 0.35 + 1.3 * smoothstep(0.03, 0.42, dot(b, vec3(0.333)));
    sky = sky * mix(1.0, 0.7, uBandOn) + b * b * 1.15 * uBandOn;
  }
  vec3 through = exp(-front.a * vec3(0.75, 1.0, 1.4));
  vec3 c = (back.rgb * open + sky * (uInside > 0.5 ? 1.0 : exp(-dot(back.rgb + front.rgb, vec3(2.0)) * open))) * through + front.rgb * open;
  // Threads and lanes stand out from the haze they lie in: light against the light round about it.
  if (uInside < 0.5) {
    vec3 wide = soft(uBack, uv, 5.0).rgb + soft(uFront, uv, 5.0).rgb;
    float here = dot(soft(uBack, uv, 2.2).rgb + soft(uFront, uv, 2.2).rgb, vec3(0.333)), round_ = dot(wide, vec3(0.333));
    c *= clamp(pow((here + 0.004) / (round_ + 0.004), 0.8), 0.5, 1.8);
    // Added light washes colours out; a little of it is given back.
    float g = dot(c, vec3(0.333));
    c = max(mix(vec3(g), c, 1.5), vec3(0.0));
  }
  // The centres stay readable: bright light is held back, its colour kept.
  float l = max(c.r, max(c.g, c.b));
  c *= 1.0 / (1.0 + l * 0.62);
  gl_FragColor = vec4(c, 1.0);
}
