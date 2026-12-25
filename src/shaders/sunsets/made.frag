// A ground that no one has measured, laid out as the measured ones: height over distance by direction and logarithm of distance.
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 oH;
uniform int uKind;           // 0: mountains of water ice at a plain's edge; 1: worn rock with shallow basins
uniform vec2 uSeed;
float fbm(vec2 p, int n) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < n; i++) { s += a * grain(p).x; p = TURN * p * 2.03 + 11.7; a *= 0.5; }
  return s;
}
/** Sharp crests: each finer one the weaker the lower it lies. */
float crests(vec2 p, int n) {
  float a = 0.55, s = 0.0, w = 1.0;
  for (int i = 0; i < n; i++) {
    float r = 1.0 - abs(grain(p).x * 2.0 - 1.0);
    r *= r * w;
    s += a * r;
    w = clamp(r * 1.8, 0.0, 1.0);
    p = TURN * p * 2.07 + 5.3;
    a *= 0.5;
  }
  return s;
}
float land(vec2 p) {
  float d = length(p);
  vec2 q = p + uSeed;
  float small = (fbm(q / 14.0, 6) - 0.5) * 1.5 + (fbm(q / 160.0, 5) - 0.5) * 9.0;
  if (uKind == 0) {
    // Blocks that stand out of a flat plain of frozen nitrogen, up to three km high, to one side.
    float far = smoothstep(2200.0, 15000.0, d) * smoothstep(0.34, 0.62, fbm(q / 26000.0, 3) + 0.10 * p.x / max(d, 1.0));
    float cells = pow(1.0 - abs(grain(q / 900.0).x * 2.0 - 1.0), 14.0) * 5.0;
    return small * 0.32 - cells + far * (crests(q / 9500.0, 9) * 3600.0 + (fbm(q / 1200.0, 5) - 0.5) * 260.0) * (0.55 + 0.45 * smoothstep(9000.0, 40000.0, d));
  }
  float hills = crests(q / 7800.0, 9) * smoothstep(300.0, 9000.0, d);
  float rise = smoothstep(4000.0, 60000.0, d);
  return small + hills * mix(330.0, 2300.0, rise) - 60.0 * smoothstep(120.0, 2500.0, d) * (1.0 - rise);
}
void main() {
  float az = vUv.x * 6.283185307, d = GD0 * exp(vUv.y * GLOG);
  float h = land(d * vec2(sin(az), cos(az))) - land(vec2(0.0));
  // A world's curve drops the far ground.
  oH = vec4(h / d, 0.0, 0.0, 1.0);
}
