// A sea of clouds, marched through: lit by the star along its own low way, and by the sky.
precision highp float;
precision highp sampler3D;
in vec2 vUv;
out vec4 fragColor;
uniform mat3 uLook;
uniform vec2 uLens;
uniform vec2 uShift;
uniform sampler2D uDome;
uniform sampler3D uPuffs;
uniform float uTime;
uniform float uFrame;
uniform float uRkm;
uniform float uDeckTop;      // km over the deck's foot
uniform float uUp;           // the eye over the deck's top (km)
uniform vec3 uCloud;
uniform float uCover;
uniform vec2 uDrift;
const float PI = 3.141592653589793;
float puffs(vec3 p, float lod) {
  float y = p.y / uDeckTop;
  vec3 q = vec3(p.x, p.y * 1.4, p.z) + vec3(uDrift.x, 0.0, uDrift.y) * uTime;
  float wide = textureLod(uPuffs, q / (uDeckTop * 22.0) + 0.31, lod - 2.5).r;
  float a = textureLod(uPuffs, q / (uDeckTop * 5.5), lod).r;
  float b = textureLod(uPuffs, q / (uDeckTop * 1.7) + vec3(0.0, uTime * 0.0006, 0.0), lod + 1.8).r;
  float c = lod < 3.0 ? textureLod(uPuffs, q / (uDeckTop * 0.55), lod + 3.4).r : 0.5;
  float n = 0.52 * a + 0.27 * b + 0.09 * c + 0.36 * (wide - 0.5) + 0.06;
  float top = smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.25, 1.0, y));
  // Below, all is cloud.
  float floor_ = 1.0 - smoothstep(0.05, 0.3, y);
  return clamp((n - 1.0 + uCover * (0.35 + 0.65 * top)) * 5.0, 0.0, 1.0) + floor_ * 1.4;
}
void main() {
  vec3 d = normalize(uLook * vec3((vUv * 2.0 - 1.0 + uShift) * uLens, -1.0));
  float R = uRkm + uDeckTop, r0 = R + uUp;
  float b = r0 * d.y, disc = b * b - (r0 * r0 - R * R);
  if (d.y >= 0.0 || disc < 0.0) { fragColor = vec4(0.0); return; }
  float t = uUp * (r0 + R) / (-b + sqrt(disc));
  float bi = b * b - (r0 * r0 - uRkm * uRkm);
  float end = bi > 0.0 ? (r0 * r0 - uRkm * uRkm) / (-b + sqrt(bi)) : -2.0 * b - t;
  end = min(end, t + uDeckTop * 90.0);
  const int N = 56;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uFrame, vec2(0.06711056, 0.00583715))));
  float T = 1.0, depth = 0.0;
  vec3 sum = vec3(0.0);
  vec3 up0 = skylight() / PI;
  vec3 s = uStarAt[0];
  // Even at the horizon light comes in over the tops.
  vec3 to = normalize(vec3(s.x, max(s.y, 0.035), s.z)), to2 = normalize(vec3(uStarAt[1].x, max(uStarAt[1].y, 0.035), uStarAt[1].z));
  vec3 E0 = sunlight(0), E1 = sunlight(1);
  float c0 = dot(d, s), c1 = dot(d, uStarAt[1]);
  float K = 7.5 / uDeckTop;
  vec3 near = textureLod(uDome, vec2(fract(atan(s.x, -s.z) / (2.0 * PI)), 0.3), 0.0).rgb, back = textureLod(uDome, vec2(fract(atan(-s.x, s.z) / (2.0 * PI)), 0.45), 0.0).rgb;
  float len = end - t;
  for (int i = 0; i < N; i++) {
    float f0 = (float(i) + jit) / float(N), dt = len / float(N) * 2.0 * f0;
    float x = t + len * f0 * f0;
    vec3 p = d * x;
    float r = sqrt(r0 * r0 + x * x + 2.0 * r0 * x * d.y);
    p.y = (x * x + 2.0 * r0 * x * d.y + r0 * r0 - uRkm * uRkm) / (r + uRkm);
    float lod = clamp(log2(x * uLens.y * uPx.y * 2.0 * 64.0 / (uDeckTop * 5.5)) , 0.0, 5.0);
    float n = puffs(p, lod);
    if (n > 0.005) {
      float y = p.y / uDeckTop;
      float od = 0.0, l = uDeckTop * 0.12, m = 0.0;
      for (int k = 0; k < 4; k++) { m += l; od += puffs(p + to * m, lod + 0.7) * l * step((p + to * m).y, uDeckTop * 1.05); l *= 2.0; }
      od *= K * 0.55;
      float hg0 = mix(0.6 / pow(max(1.36 - 1.2 * c0, 0.05), 1.5), 0.9, 0.35), hg1 = mix(0.6 / pow(max(1.36 - 1.2 * c1, 0.05), 1.5), 0.9, 0.35);
      // Light that has turned many times goes deeper and forgets its way.
      vec3 c = E0 * (exp(-od) * hg0 + 0.55 * exp(-od * 0.28) + 0.18 * exp(-od * 0.07)) / (4.0 * PI) * 1.5;
      if (uSuns > 1) {
        float o2 = puffs(p + to2 * uDeckTop * 0.4, lod + 0.7) * uDeckTop * 0.9 * K * 0.55;
        c += E1 * (exp(-o2) * hg1 + 0.55 * exp(-o2 * 0.28)) / (4.0 * PI) * 1.5;
      }
      float open = 0.25 + 0.75 * smoothstep(0.0, 0.85, y);
      c += (up0 * 0.45 + mix(back, near, 0.5 + 0.5 * c0) * 0.55) * open;
      c *= uCloud;
      float a = 1.0 - exp(-n * K * dt);
      sum += T * a * c;
      depth += T * a * x;
      T *= 1.0 - a;
      if (T < 0.01) break;
    }
  }
  float a = 1.0 - T;
  if (a < 0.003) { fragColor = vec4(0.0); return; }
  sum /= a;
  depth /= a;
  vec3 fog = exp(-uHazeRgb * depth);
  vec3 sky = textureLod(uSky, vUv, 0.0).rgb;
  fragColor = vec4(mix(sky, sum, fog) * a, a);
}
