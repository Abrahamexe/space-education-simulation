// The Milky Way as seen all round from one place in it: one of several jittered passes over the whole
// sky (longitude × latitude in the disc's frame). Steps grow with distance, so near clouds and the far
// disc get the same detail on the sky. Same picture, light and dust as the volume seen from outside.
// Units: kpc. gasnoise.glsl is prepended.

uniform sampler2D uImg;
uniform float uWidth;
uniform float uLod;
uniform float uPass;
uniform float uTexel;      // angle of one texel (rad)
uniform vec3 uCam;

varying vec2 vNdc;

const int STEPS = 170;

float lu(vec3 c) { return dot(c, vec3(0.3, 0.5, 0.2)); }
vec3 im(vec2 p, float l) { return textureLod(uImg, p / uWidth + 0.5, max(l + uLod, 0.0)).rgb; }

void main() {
  float lon = vNdc.x * 3.1415927;
  float lat = vNdc.y * 1.5707963;
  vec3 rd = vec3(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat));
  vec3 col = vec3(0.0);
  vec3 Tr = vec3(1.0);
  // Only the stretch inside the disc: |z| < 3, R < 19.
  float sz = abs(rd.z) < 1e-5 ? 1e-5 : rd.z;
  vec2 tz = (vec2(-3.0, 3.0) - uCam.z) / sz;
  float a = max(dot(rd.xy, rd.xy), 1e-8);
  float b = dot(uCam.xy, rd.xy);
  float disc = b * b - a * (dot(uCam.xy, uCam.xy) - 361.0);
  float s = sqrt(max(disc, 0.0));
  float t0 = max(max(min(tz.x, tz.y), (-b - s) / a), 0.04);
  float t1 = min(max(tz.x, tz.y), (-b + s) / a);
  if (disc > 0.0 && t1 > t0) {
    float j = fract(ign(gl_FragCoord.xy) + uPass * 0.618034);
    float g = log(t1 / t0) / float(STEPS);
    for (int i = 0; i < STEPS; i++) {
      float t = t0 * exp(g * (float(i) + j));
      float dt = t * g;
      vec3 p = uCam + rd * t;
      float R = length(p.xy);
      float az = abs(p.z);
      float px = t * uTexel * 1.05;
      float Ll = lu(im(p.xy, 6.0));
      float fade = smoothstep(19.0, 11.0, R);
      float c0 = exp(-R * R / 5.0);
      float hz = 0.2 + 0.34 * c0;
      // The nearest stars are drawn one by one: their share of the smooth light is left out.
      float inner = smoothstep(0.35, 1.6, t);
      vec3 old = mix(vec3(0.62, 0.7, 1.0), vec3(1.0, 0.74, 0.45), smoothstep(10.0, 2.0, R));
      vec3 em = old * Ll * exp(-az / hz) / hz * 0.16 * fade * (1.0 + 1.6 * c0) * mix(0.2, 1.0, inner);
      vec3 kap = vec3(0.0);
      if (az < 0.75) {
        float ln = log2(max(px * 33.0, 0.02));
        float lp = log2(max(px * 4096.0 / uWidth, 1.0));
        vec3 w1 = N((p + p.yzx * 0.37) * 0.43, ln);
        vec3 w2 = N(p * 1.9 + 0.3, ln + 1.8);
        vec2 pw = p.xy + w1.xy * 0.5 + w2.xy * 0.22;
        vec3 hi = im(pw, max(2.2, lp));
        float arm = max(lu(im(pw, max(3.6, lp))) - Ll * 0.86, 0.0);
        float n = F(p * 2.1, ln + 1.0);
        float n2 = F2(p.yxz * 5.3 + 11.0, ln + 2.3);
        float n3 = F(p.zxy * 14.0 + 5.0, ln + 3.8);
        float n4 = F2(p * 37.0 + 9.0, ln + 5.2);
        em *= 0.35 + 1.5 * n * n2 + 0.5 * n;
        // Young blue stars and glowing hydrogen in the arms.
        float zz = p.z + w1.z * 0.2 + w2.z * 0.08;
        float gg = exp(-zz * zz / 0.0072) / 0.06;
        em += vec3(0.5, 0.68, 1.0) * arm * gg * 0.6 * (0.1 + 1.6 * n * n * n + 1.2 * n2 * n2 * n) * fade * (1.0 - c0) * inner;
        float h2 = max(hi.r - max(hi.g, hi.b) * 1.02, 0.0);
        em += vec3(1.0, 0.22, 0.32) * h2 * gg * 6.4 * n2 * n2 * n * n3 * smoothstep(0.8, 3.0, t);
        // Dust: a thin torn layer that wanders off the plane.
        float zd = p.z + w1.z * 0.5 + w2.z * 0.24 + (n3 - 0.5) * 0.05;
        float hd = 0.05 + 0.07 * n;
        float gd = exp(-zd * zd / (2.0 * hd * hd)) / hd;
        float wisp = smoothstep(0.45, 0.95, n * 0.62 + 0.4 * n2 + 0.3 * n3 + 0.34 * (n4 - 0.45) - 0.1);
        float k = (0.03 + 3.4 * wisp * wisp + 1.6 * wisp * n3 * arm / (Ll + 0.03)) * gd * fade * 0.2 * smoothstep(0.08, 0.35, t);
        kap = vec3(0.62, 1.0, 1.45) * k;
        em += vec3(0.5, 0.34, 0.26) * k * 0.02 * Ll;
      }
      vec3 x = exp(-kap * dt);
      col += Tr * em * dt * (0.5 + 0.5 * x);
      Tr *= x;
      if (max(Tr.r, Tr.b) < 0.01) break;
    }
  }
  gl_FragColor = vec4(col, 1.0);
}
