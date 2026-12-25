// What every pass knows of the four galaxies: Milky Way, Andromeda, Triangulum, Large Magellanic Cloud. kpc, Myr.
uniform vec3 uC[4];      // centres
uniform vec3 uCv[4];     // their speeds
uniform vec3 uN[4];      // spin axes
uniform vec3 uE[4];      // a fixed direction in each disc
uniform vec4 uHalo[4];   // G·M/m(c), scale radius, virial radius, G·M of the bulge
uniform vec4 uDisc[4];   // G·M, a, b (Miyamoto–Nagai), the bulge's a
uniform vec4 uFix[4];    // what a galaxy's own path asks for beyond the others' pull at its centre, and its hold on stars
uniform vec4 uReach;     // how far out (kpc) stars go along with each centre
uniform ivec2 uGrid;

const float PI = 3.141592653589793;

vec3 pull(vec3 x, int k) {
  vec3 d = x - uC[k];
  float r2 = dot(d, d) + 0.02;
  float r = sqrt(r2);
  float q = min(r, uHalo[k].z) / uHalo[k].y;
  vec3 a = -d * uHalo[k].x * (log(1.0 + q) - q / (1.0 + q)) / (r2 * r);
  float s = r + uDisc[k].w;
  a -= d * uHalo[k].w / (r * s * s);
  float z = dot(d, uN[k]);
  float B = sqrt(z * z + uDisc[k].z * uDisc[k].z);
  float A = uDisc[k].y + B;
  float D = dot(d, d) - z * z + A * A;
  a -= uDisc[k].x / (D * sqrt(D)) * (d - uN[k] * z + uN[k] * z * A / B);
  return a;
}

/** The pull of all four, and with it what carries a galaxy's stars along with its centre. */
vec3 field(vec3 x) {
  vec3 a = pull(x, 0) + pull(x, 1) + pull(x, 2) + pull(x, 3);
  vec4 w;
  for (int k = 0; k < 4; k++) {
    vec3 d = x - uC[k];
    float q = dot(d, d) / (uReach[k] * uReach[k]);
    w[k] = uFix[k].w / (1.0 + q * q) / (0.02 + q);
  }
  float s = w.x + w.y + w.z + w.w;
  // Between two galaxies a star goes with the nearer; far from all of them it goes alone.
  vec3 f = (uFix[0].xyz * w.x + uFix[1].xyz * w.y + uFix[2].xyz * w.z + uFix[3].xyz * w.w) / max(s, 1e-9);
  return a + f * min(1.0, s * 0.8);
}

float h1(uint n) {
  n = (n << 13U) ^ n;
  n = n * (n * n * 15731U + 789221U) + 1376312589U;
  return float(n & 0x7fffffffU) / 2147483648.0;
}
uint seedOf(ivec2 p, uint k) { return uint(p.x) * 1973U + uint(p.y) * 9277U + k * 26699U + 911U; }

/** Whose star this is, and what: 0 bulge, 1 old disc, 2 young disc, 3 a cluster just born, 4 dust. */
void kindOf(ivec2 p, out int gal, out int kind) {
  float g = h1(seedOf(p, 1U));
  gal = g < 0.44 ? 0 : g < 0.92 ? 1 : g < 0.975 ? 2 : 3;
  float c = h1(seedOf(p, 2U));
  float bulge = gal == 0 ? 0.13 : gal == 1 ? 0.24 : gal == 2 ? 0.02 : 0.0;
  kind = c < bulge ? 0 : c < 0.55 ? 1 : c < 0.80 ? 2 : c < 0.82 ? 3 : 4;
}
