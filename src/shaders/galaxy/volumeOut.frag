// The accumulated volume over the scene (light added, background dimmed by its dust), with the
// disc's stars at full resolution.

precision highp float;

uniform sampler2D uVol;
uniform sampler2D uImg;
uniform float uWidth;
uniform float uLod;
uniform vec3 uCam;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uFwd;
uniform float uPix;        // angle of one screen pixel (rad)
uniform float uK;          // fade
uniform float uCoarse;     // how much coarser the volume's pixels are (mip levels)

varying vec2 vNdc;

float h1(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec2 h2(vec2 p) { return vec2(h1(vec3(p, 1.7)), h1(vec3(p, 9.2))); }
float lu(vec3 c) { return dot(c, vec3(0.3, 0.5, 0.2)); }

// Stars on the mid-plane in cells that keep their size on screen: levels fade into each other as the
// camera moves in, so none pop. They circle with the disc (discWave.ts, prepended): p is turned back
// by the flow's angle a and the drawn dot is freed of the shear. `away`: along the view, in the plane.
vec3 stars(vec2 p0, float R, float gen, float px, vec2 away, float squash) {
  float a = flowAngle(R, gen);
  float shear = flowShear(R, gen);
  vec2 p = cw(p0, -a);
  vec2 er = p / max(R, 1e-3);
  vec2 et = vec2(er.y, -er.x);
  vec2 e = cw(away, -a);
  float seed = flowCycle(gen) * 13.0;
  vec3 c = vec3(0.0);
  float l = log2(px);
  float base = floor(l);
  for (int k = 0; k < 3; k++) {
    float lev = base + float(k) * 1.0;
    float w = k == 0 ? 1.0 - fract(l) : k == 2 ? fract(l) : 1.0;
    float s = exp2(lev) * 9.0;
    vec2 g = floor(p / s);
    for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
      vec2 q = g + vec2(i, j) - step(fract(p / s), vec2(0.5));
      float m = h1(vec3(q, lev + 3.0 + seed));
      if (m < 0.5) continue; // under 0.003: not to be seen
      vec2 r = h2(q + lev * 77.0 + seed);
      vec2 d = (p - (q + 0.25 + r * 0.5) * s) / px;
      d += et * dot(er, d) * shear;
      d = vec2(dot(d, vec2(-e.y, e.x)), dot(d, e) * squash);
      float b = pow(m, 9.0) * 1.7;
      c += mix(vec3(1.0, 0.78, 0.55), vec3(0.62, 0.78, 1.0), h1(vec3(q, 8.0))) * b * exp(-dot(d, d) * 1.3) * w;
    }
  }
  return c;
}

void main() {
  vec4 v = texture2D(uVol, vNdc * 0.5 + 0.5);
  vec3 col = v.rgb;
  vec3 rd = normalize(uFwd + uRight * vNdc.x + uUp * vNdc.y);
  float slope = abs(rd.z) < 1e-5 ? 1e-5 : rd.z;
  float t = -uCam.z / slope;
  if (t > 0.0) {
    vec3 s = uCam + rd * t;
    float R = length(s.xy);
    float tilt = 0.0; // slope of the disc here, along the view
    vec2 away = rd.xy / max(length(rd.xy), 1e-4);
    // Onto the warped disc.
    if (R < 23.0 && abs(rd.z) > 0.08) {
      float level = length(rd.xy);
      for (int i = 0; i < 3; i++) {
        vec2 on = s.xy + away * 0.4;
        float w = wave(s.xy, R);
        tilt = (wave(on, length(on)) - w) / 0.4;
        float k = rd.z - tilt * level;
        // Never steeper to follow than the view itself: no leap to another fold.
        k = sign(rd.z) * max(k * sign(rd.z), abs(rd.z) * 0.5);
        t -= clamp((s.z - w) / k, -4.0, 4.0);
        s = uCam + rd * t;
        R = length(s.xy);
      }
    }
    if (R < 21.0) {
      // The picture's own fine detail at screen resolution, over the coarser volume.
      float l0 = log2(max(t * uPix * 4096.0 / uWidth, 0.5));
      vec2 uv = s.xy / uWidth + 0.5;
      float fine = lu(textureLod(uImg, uv, max(l0 - 0.3 + uLod, 0.0)).rgb);
      float base = lu(textureLod(uImg, uv, max(l0 + uCoarse + 1.7 + uLod, 0.0)).rgb);
      float sharp = clamp((fine + 0.004) / (base + 0.004), 0.35, 2.6);
      col *= mix(1.0, sharp, 0.8 * smoothstep(0.1, 0.4, abs(rd.z)) * smoothstep(-0.6, 0.6, l0));
      float L = lu(textureLod(uImg, uv, max(1.5 + uLod, 0.0)).rgb);
      float px = t * uPix * 1.15;
      // How foreshortened the disc is: a star keeps its round dot on the warp too.
      float sq = max(abs(rd.z - tilt * length(rd.xy)), 0.12);
      float show = sqrt(v.a) * (0.05 + 1.5 * L) * smoothstep(21.0, 13.0, R) * (1.0 - smoothstep(3.0, 0.8, R) * 0.8);
      // The two flows take turns; one that is out, or stars too faint to see, are not worked out.
      float w0 = flowWeight(0.0) * show;
      float w1 = flowWeight(0.5) * show;
      if (w0 > 0.0015) col += stars(s.xy, R, 0.0, px, away, sq) * w0;
      if (w1 > 0.0015) col += stars(s.xy, R, 0.5, px, away, sq) * w1;
    }
  }
  col *= 1.35;
  float l = lu(col);
  col = max(mix(vec3(l), col, 1.3), 0.0) * pow(max(l, 1e-4) / 0.35, 0.16);
  gl_FragColor = vec4(col * uK, mix(1.0, v.a, uK));
}
