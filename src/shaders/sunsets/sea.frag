// A sea to the horizon, of water, of methane or of molten rock: waves finer than a pixel become its roughness.
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform mat3 uLook;
uniform vec2 uLens;
uniform vec2 uShift;
uniform sampler2D uDome;
uniform float uTime;
uniform int uKind;           // 0 water, 1 methane, 2 lava
uniform float uRkm;
uniform vec3 uDeep;
const float PI = 3.141592653589793;
const float EYE = 4.0;
vec3 dome(vec3 d) { return textureLod(uDome, vec2(fract(atan(d.x, -d.z) / (2.0 * PI)), sqrt(clamp(asin(clamp(d.y, 0.0, 1.0)) / (PI * 0.5), 0.0, 1.0))), 0.0).rgb; }
vec3 cells(vec2 p) {
  // Distance to the nearest crack between plates, and the plate's own number.
  vec2 i = floor(p), f = p - i;
  float a = 9.0, b = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(x, y);
    vec2 o = 0.5 + 0.42 * sin(uTime * 0.05 + 6.2831 * vec2(hash(i + c), hash(i + c + 57.0)));
    float d = length(c + o - f);
    if (d < a) { b = a; a = d; id = hash(i + c + 113.0); } else b = min(b, d);
  }
  return vec3(b - a, id, a);
}
void main() {
  vec3 d = normalize(uLook * vec3((vUv * 2.0 - 1.0 + uShift) * uLens, -1.0));
  if (d.y > -1e-5) discard;
  float t = EYE / -d.y;
  if (t > 3e5) t = 3e5;
  vec2 p = d.xz * t;
  float px = t * uLens.y * 2.0 * uPx.y;
  float along = px / max(-d.y, 0.002);     // a pixel is long on the water
  if (uKind == 2) {
    vec3 c = vec3(0.0);
    vec2 q = p + 1.4 * (vec2(grain(p * 0.16).x, grain(p * 0.16 + 31.0).x) - 0.5) * 6.0;
    float hot = 0.0, w = 0.0, amp = 1.0;
    float size = 26.0;
    float tone = 0.0;
    for (int k = 0; k < 3; k++) {
      vec3 v = cells(q / size + float(k) * 7.7);
      float keep = smoothstep(1.4, 0.3, along / size);
      float crack = smoothstep(0.16 + min(along / size, 0.5) * 0.4, 0.0, v.x);
      hot += amp * mix(0.24, crack, keep);
      tone += amp * mix(0.5, v.y, keep);
      w += amp;
      amp *= 0.55;
      size *= 0.31;
    }
    hot = clamp(hot / w * 1.35, 0.0, 1.0);
    float swell = grain(p / 130.0 + uTime * 0.02).x;
    hot = mix(hot, 1.0, smoothstep(0.66, 0.86, swell) * 0.75);
    float n = grain(q * 1.7).x * smoothstep(1.0, 0.2, along);
    // Kelvin: crust 1500, open melt 2500; the light rises steeply with it.
    float T = mix(1500.0, 2500.0, pow(hot, 0.8)) + 60.0 * (tone / w - 0.5);
    float lum = 0.034 * exp(-25000.0 * (1.0 / T - 1.0 / 2500.0));
    vec3 glow = lum * mix(vec3(2.35, 0.55, 0.02), vec3(1.95, 0.83, 0.16), smoothstep(1500.0, 2600.0, T));
    vec3 alb = mix(vec3(0.045, 0.04, 0.038), vec3(0.09), n * 0.6);
    c = alb / PI * (sunlight(0) * max(uStarAt[0].y, uWide[0] * 0.2) + skylight());
    // Glassy crust: the low star lies on it.
    vec3 r = reflect(d, normalize(vec3((n - 0.5) * 0.25, 1.0, (grain(q * 1.7 + 9.0).x - 0.5) * 0.25)));
    float f = 0.04 + 0.6 * pow(1.0 - max(-d.y, 0.0), 5.0);
    r.y = abs(r.y);
    // The star's own wide face, blurred by the crust.
    float off = acos(clamp(dot(r, uStarAt[0]), -1.0, 1.0));
    float soft = 0.10 + 0.12 * n;
    c += f * (dome(r) + (1.0 - 0.7 * hot) * sunlight(0) / (PI * uWide[0] * uWide[0]) * smoothstep(uWide[0] + soft, uWide[0] - soft, off));
    c += glow * uPre;
    fragColor = shown(through(c, t * 0.001));
    fragColor.rgb *= min(1.0, 1.25 / max(dot(fragColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-6));
    return;
  }
  // Water: a steady wind across the picture; methane under Titan's still air hardly moves.
  float force = uKind == 0 ? 1.0 : 0.10;
  vec2 s = vec2(0.0);
  float rough = uKind == 0 ? 0.0016 : 0.00002;
  float len = uKind == 0 ? 34.0 : 9.0, a = 0.05;
  float g = uKind == 0 ? 9.81 : 1.35;
  vec2 dir = vec2(0.72, 0.69);
  for (int k = 0; k < 16; k++) {
    float K = 2.0 * PI / len;
    float ph = dot(p, dir) * K - sqrt(g * K) * uTime + 6.28 * hash(vec2(float(k), 3.0));
    // Groups: no wave goes on for ever.
    float grp = 0.4 + 1.2 * grain(p / (len * 5.0) + float(k) * 3.1).x;
    float keep = exp(-pow(along * K * 0.35, 2.0));
    float slope = a * force * grp;
    s += dir * cos(ph) * slope * keep;
    rough += 0.5 * slope * slope * (1.0 - keep);
    float turn = 0.95 + 1.15 * sin(float(k) * 2.399 + 0.7) * (0.55 + 0.03 * float(k));
    dir = vec2(sin(turn), cos(turn));
    len *= 0.72;
    a *= 0.985;
  }
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
  if (dot(n, d) > -0.01) n = normalize(n - d * (dot(n, d) + 0.02));
  float ior = uKind == 0 ? 0.0204 : 0.0146;
  // The mean over waves not seen one by one: they lean towards the eye.
  float look = max(-dot(n, d), 0.0) + 0.55 * sqrt(rough);
  float f = ior + (1.0 - ior) * pow(1.0 - min(look, 1.0), 5.0);
  vec3 r = reflect(d, n);
  r.y = abs(r.y) + 0.8 * sqrt(rough);
  vec3 c = f * dome(normalize(r)) + (1.0 - f) * uDeep * skylight() / PI;
  for (int i = 0; i < uSuns; i++) {
    vec3 h = normalize(uStarAt[i] - d);
    float z = max(dot(h, n), 1e-3);
    float m = 2.0 * (rough + uWide[i] * uWide[i] * 0.25 + 1e-6);
    float D = exp(-(1.0 - z * z) / (z * z * m)) / (PI * m * z * z * z * z);
    float F = ior + (1.0 - ior) * pow(1.0 - max(dot(h, -d), 0.0), 5.0);
    c += sunlight(i) * F * D / (4.0 * max(look, 0.03)) * smoothstep(-uWide[i], uWide[i], uStarAt[i].y);
  }
  fragColor = shown(through(c, t * 0.001));
}
