// What lies between the eye and the far end of each ray: light sent on by gas, haze and billows, and how much passes through.
precision highp float;
precision highp sampler3D;
in vec2 vUv;
layout(location = 0) out vec4 oLight;
layout(location = 1) out vec4 oThrough;
uniform mat3 uLook;
uniform vec2 uLens;
uniform vec2 uShift;
uniform vec2 uPx;
uniform sampler2D uTab;      // by height: 0 extinction, 1 scattering, 2 light from all round, 3 its upward flow, 4 sunlight
uniform sampler3D uPuffs;
uniform vec3 uSpan;          // lowest, highest, ground (km)
uniform float uR;
uniform float uEye;
uniform vec3 uSun;
uniform int uDecks;
uniform vec4 uBox[4];        // from, to, size of the billows (km), cover
uniform vec4 uInk[4];        // albedo; extinction (1/km)
uniform vec2 uDrift;
uniform float uFrame;
uniform vec4 uFlash;         // lightning: place from the eye (km), strength
uniform sampler2D uOldLight;
uniform sampler2D uOldThrough;
uniform float uKeep;
const float PI = 3.141592653589793;
vec3 tab(int row, float h) { return textureLod(uTab, vec2(clamp((h - uSpan.x) / (uSpan.y - uSpan.x), 0.0, 1.0), (float(row) + 0.5) / 5.0), 0.0).rgb; }
// Every size of billow lies its own way, or the repeats would line up into rays towards the horizon.
vec3 lay(vec3 q, vec2 a) { return vec3(q.x * a.x - q.z * a.y, q.y, q.x * a.y + q.z * a.x); }
float puff(int k, vec3 p, float h, float x) {
  vec4 b = uBox[k];
  float y = (h - b.x) / (b.y - b.x);
  if (y <= 0.0 || y >= 1.0) return 0.0;
  vec3 q = vec3(p.x + uDrift.x + float(k) * 71.0, (h - b.x) * 1.3, p.z + uDrift.y);
  // Finer than a pixel, the noise gives its mean.
  float lod = log2(max(x * uLens.y * uPx.y * 2.0 * 64.0 / b.z, 1e-4));
  lod += log2(1.0 + x / (b.z * 45.0));
  float wide = textureLod(uPuffs, lay(q, vec2(0.8253, 0.5646)) / (b.z * 22.0) + 0.31, lod - 4.5).r;
  // Fields of cloud and clear stretches between them.
  wide += 0.75 * (textureLod(uPuffs, vec3(q.x, 0.0, q.z) / (b.z * 120.0) + 0.67, max(lod - 6.9, 0.0)).r - 0.5);
  float a = textureLod(uPuffs, lay(q, vec2(0.3624, 0.9320)) / (b.z * 5.5) + 0.22 * wide, lod - 2.5).r;
  float c = textureLod(uPuffs, lay(q, vec2(-0.5885, 0.8085)) / (b.z * 1.7) + 0.35 * a, lod - 0.8).r;
  float e = lod < 3.0 ? textureLod(uPuffs, q / (b.z * 0.5), lod + 1.0).r : 0.5;
  float f = lod < 0.0 ? textureLod(uPuffs, q / (b.z * 0.14), lod + 2.8).r : 0.5;
  float n = 0.50 * a + 0.26 * c + 0.10 * e + 0.05 * f + 0.38 * (wide - 0.5) + 0.05;
  float body = smoothstep(0.0, 0.10, y) * (1.0 - smoothstep(0.35, 1.0, y));
  // Denser in the hearts, thin in the folds: seen from within they still part.
  return clamp((n - 1.0 + b.w * (0.3 + 0.7 * body)) * 4.5, 0.0, 1.0) * (0.3 + 1.7 * smoothstep(0.3, 0.8, 0.62 * c + 0.38 * e));
}
float hg(float c, float g) { return (1.0 - g * g) / (4.0 * PI * pow(1.0 + g * g - 2.0 * g * c, 1.5)); }
void main() {
  vec3 d = normalize(uLook * vec3((vUv * 2.0 - 1.0 + uShift) * uLens, -1.0));
  float r0 = uR + uEye, b = r0 * d.y;
  float low = uR + uSpan.z, top = uR + uSpan.y;
  float q = b * b - (r0 * r0 - low * low);
  float end = -b + sqrt(max(0.0, b * b - (r0 * r0 - top * top)));
  if (d.y < 0.0 && q > 0.0) end = min(end, (r0 * r0 - low * low) / (-b + sqrt(q)));
  float c = dot(d, uSun);
  float gas = 3.0 / (16.0 * PI) * (1.0 + c * c), peak = mix(hg(c, 0.8), hg(c, -0.15), 0.25);
  float wideGlow = hg(c, 0.62);
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uFrame, vec2(0.06711056, 0.00583715))));
  vec3 T = vec3(1.0), L = vec3(0.0);
  float x = 0.0;
  vec3 rest = vec3(0.0);
  float least = max(0.004, 0.0006 * (uSpan.y - uSpan.x)) * (uEye - uSpan.z < 1.0 ? 0.2 : 1.0);
  for (int i = 0; i < 120; i++) {
    if (x >= end) break;
    float h = (x * x + 2.0 * r0 * x * d.y + r0 * r0 - uR * uR) / (sqrt(max(0.0, x * x + 2.0 * r0 * x * d.y + r0 * r0)) + uR);
    float slope = (x + r0 * d.y) / (uR + h);
    float dt = max(least, x * 0.09 + (uSpan.y - uSpan.x) * 0.006);
    for (int k = 0; k < uDecks; k++) {
      float thick = uBox[k].y - uBox[k].x;
      bool in_ = h > uBox[k].x - 0.01 * thick && h < uBox[k].y + 0.01 * thick;
      float s = max(abs(slope), 0.05);
      if (in_) dt = min(dt, max(min(thick * 0.05 / s, uBox[k].z * 0.35), x * 0.016 + least));
      else {
        float gap = h > uBox[k].y ? h - uBox[k].y : uBox[k].x - h;
        if ((h > uBox[k].y) == (slope < 0.0)) dt = min(dt, max(gap / s, thick * 0.05));
      }
    }
    dt = min(dt, end - x);
    float t = x + dt * jit;
    float y = (t * t + 2.0 * r0 * t * d.y + r0 * r0 - uR * uR) / (sqrt(max(0.0, t * t + 2.0 * r0 * t * d.y + r0 * r0)) + uR);
    vec3 e = tab(0, y), s = tab(1, y), J = tab(2, y), up = tab(3, y), D = tab(4, y);
    // Light from all round, with more of it from the brighter side.
    vec3 S = s * (max(J - 1.5 * up * d.y * 0.5, vec3(0.0)) + D * mix(gas, peak, 0.35));
    vec3 p = d * t;
    for (int k = 0; k < uDecks; k++) {
      if (y <= uBox[k].x || y >= uBox[k].y) continue;
      float n = puff(k, p, y, t);
      if (n < 0.004) continue;
      float thick = uBox[k].y - uBox[k].x;
      float od = 0.0, l = min(thick * 0.1, uBox[k].z * 0.4), m = 0.0;
      for (int j = 0; j < 4; j++) { m += l; od += puff(k, p + uSun * m, y + uSun.y * m, t) * l; l *= 1.9; }
      od *= uInk[k].a;
      vec3 roof = tab(4, uBox[k].y);
      // The straight light dies within the billow; that turned a few times goes deeper.
      vec3 sun = roof * (exp(-od) * peak + 0.03 * exp(-od * 0.22) + 0.16 * wideGlow * exp(-od * 0.34));
      float cave = puff(k, p, y + thick * 0.16, t);
      vec3 round_ = max(J * (1.12 - 0.62 * cave * (1.0 - 0.4 * n)) - up * d.y * 0.6, vec3(0.0));
      vec3 bolt = vec3(0.0);
      if (uFlash.w > 0.0) { vec3 o = p - uFlash.xyz; float r2 = dot(o, o); bolt = vec3(0.62, 0.74, 1.0) * uFlash.w / (r2 + 3.0) * exp(-sqrt(r2) * 0.10); }
      e += n * uInk[k].a;
      s += n * uInk[k].a;
      S += n * uInk[k].a * uInk[k].rgb * (round_ + sun + bolt);
    }
    vec3 a = exp(-e * dt);
    rest = S / max(e, vec3(1e-9));
    L += T * rest * (1.0 - a);
    T *= a;
    if (max(T.r, max(T.g, T.b)) < 0.004) { T = vec3(0.0); break; }
    x += dt;
  }
  // Grazing rays run out of steps within thick air: what is left of them is that air's own light.
  if (x < end * 0.98) { vec3 k = smoothstep(vec3(0.9), vec3(0.5), T); L += T * rest * k; T *= 1.0 - k; }
  vec4 was = textureLod(uOldLight, vUv, 0.0), then = textureLod(uOldThrough, vUv, 0.0);
  oLight = vec4(mix(L, was.rgb, uKeep), 1.0);
  oThrough = vec4(mix(T, then.rgb, uKeep), 1.0);
}
