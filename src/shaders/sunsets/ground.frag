precision highp float;
uniform sampler2D uSlope;
uniform sampler2D uMap;
uniform sampler2D uShadow;
uniform sampler2D uDome;
uniform vec3 uTone;          // what the ground's map is tinted with
uniform float uGrey;         // how much of the map's own colour goes
uniform float uAirless;
uniform float uWater;        // height of still water (m under the feet), 0: none
uniform vec3 uDeep;
uniform float uTime;
uniform vec3 uFromBody;      // light of a great body in the sky, and where it stands
uniform vec3 uBodyAt;
in float vCol;
in float vRow;
in vec3 vPos;
out vec4 fragColor;
const float PI = 3.141592653589793;
float soil(vec3 n, vec3 l, vec3 v) {
  float i = dot(n, l), e = max(dot(n, v), 0.03), k = max(i, 0.0);
  return mix(k, 1.6 * k / (k + e), mix(0.25, 0.55, uAirless)) * smoothstep(-0.02, 0.03, i);
}
vec3 dome(vec3 d) { return textureLod(uDome, vec2(fract(atan(d.x, -d.z) / (2.0 * PI)), sqrt(clamp(asin(clamp(d.y, 0.0, 1.0)) / (PI * 0.5), 0.0, 1.0))), 0.0).rgb; }
void main() {
  float dist = length(vPos.xz);
  vec2 dir = vec2(vPos.x, -vPos.z) / max(dist, 1e-4);
  vec2 uv = vec2(vCol / GW, vRow / GH);
  vec2 g = texture(uSlope, uv).rg;
  vec2 s = g.x * dir + g.y * vec2(dir.y, -dir.x);
  float px = max(length(fwidth(vPos.xz)), 1e-4);
  vec2 q = vec2(vPos.x, -vPos.z);
  float speck = 0.0, size = 0.55;
  for (int k = 0; k < 6; k++) {
    float w = smoothstep(0.75, 0.2, px / size) * smoothstep(70.0, 25.0, dist);
    if (w > 0.0) {
      vec3 n = grain(q / size + float(k) * 17.3);
      s += n.yz * w * 0.1;
      speck += (n.x - 0.5) * w * 0.13;
    }
    size *= 0.47;
    q = TURN * q;
  }
  vec3 n = normalize(vec3(-s.x, 1.0, s.y));
  vec3 v = -normalize(vPos);
  vec3 alb = texture(uMap, vec2(uv.x, 1.0 - uv.y)).rgb * (1.0 + speck);
  alb = mix(alb, vec3(dot(alb, vec3(0.3, 0.55, 0.15))), uGrey) * uTone;
  float dv = fwidth(vRow) / GH, lit = 0.0;
  for (int k = -1; k <= 1; k++) lit += texture(uShadow, uv + vec2(0.0, dv * float(k) * 0.33)).r;
  lit /= 3.0;
  float opp = max(dot(v, uStarAt[0]), 0.0);
  float surge = 1.0 + (0.45 * exp(-(1.0 - opp) * 60.0) + 0.3 * exp(-(1.0 - opp) * 6.0)) * mix(0.4, 1.0, uAirless);
  vec3 low = normalize(vec3(uStarAt[0].x, max(uStarAt[0].y, uWide[0] * 0.35), uStarAt[0].z));
  vec3 c = sunlight(0) * soil(n, low, v) * lit * surge;
  // The bright side of the sky lights slopes that face it.
  vec3 side = dome(normalize(vec3(n.x * 0.6 + uStarAt[0].x * 0.25, 0.42, n.z * 0.6 + uStarAt[0].z * 0.25)));
  c += mix(skylight() * (0.55 + 0.45 * n.y), side * PI * 0.8, 0.45);
  c += uFromBody * max(dot(n, uBodyAt), 0.0);
  c *= alb / PI;
  fragColor = shown(through(c, length(vPos) * 0.001));
}
