precision highp float;
precision highp int;
//COMMON
uniform vec4 uSize[4]; // disc scale length, outermost, bulge radius, thickness
layout(location = 0) out vec4 oPos;
layout(location = 1) out vec4 oVel;

float gauss(ivec2 p, uint k) {
  return sqrt(-2.0 * log(max(h1(seedOf(p, k)), 1e-6))) * cos(2.0 * PI * h1(seedOf(p, k + 1U)));
}

/** Today's discs: each star on a nearly round path in its galaxy's own pull. */
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  int g, kind;
  kindOf(p, g, kind);
  vec3 n = uN[g], e = uE[g], f = cross(n, e);
  vec4 s = uSize[g];
  vec3 x;
  vec3 v;
  if (kind == 0) {
    float u = sqrt(h1(seedOf(p, 3U)) * 0.72);
    float r = s.z * u / (1.0 - u);
    float c = 2.0 * h1(seedOf(p, 4U)) - 1.0;
    float a = 2.0 * PI * h1(seedOf(p, 5U));
    float q = sqrt(1.0 - c * c);
    x = r * (q * cos(a) * e + q * sin(a) * f + 0.75 * c * n);
    float vc = sqrt(max(length(pull(uC[g] + x, g)) * r, 0.0));
    v = 0.52 * vc * clamp(vec3(gauss(p, 6U), gauss(p, 8U), gauss(p, 10U)), -1.8, 1.8);
  } else {
    // An exponential disc, a little fuller far out so that its faint edge is drawn too.
    float r = -s.x * log(max(h1(seedOf(p, 3U)) * h1(seedOf(p, 4U)), 1e-7));
    if (r > s.y) r = s.y * sqrt(h1(seedOf(p, 12U)));
    float a = 2.0 * PI * h1(seedOf(p, 5U));
    vec3 er = cos(a) * e + sin(a) * f;
    vec3 et = cross(n, er);
    float thick = s.w * (kind == 1 ? 1.0 : 0.35);
    x = r * er + n * gauss(p, 6U) * thick;
    float vc = sqrt(max(-dot(pull(uC[g] + r * er, g), er) * r, 0.0));
    float hot = (kind == 1 ? 0.1 : 0.03) * vc;
    v = vc * et + hot * (er * gauss(p, 8U) + 0.7 * et * gauss(p, 10U)) + n * gauss(p, 13U) * hot * 0.5;
  }
  oPos = vec4(uC[g] + x, 1.0);
  oVel = vec4(uCv[g] + v, 0.0);
}
