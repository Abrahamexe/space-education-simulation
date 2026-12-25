precision highp float;
precision highp int;
//COMMON
in vec2 position;
uniform sampler2D uPos;
uniform sampler2D uVel;
uniform sampler2D uFace;  // the Milky Way from above
uniform float uHasFace;
uniform mat4 uView;
uniform mat4 uProj;
uniform vec3 uEye;
uniform float uFocal;     // pixels to a radian
uniform float uTurn[2];   // how far the arms have turned
uniform float uAge;       // 0: discs as today; 1: no star has been born for long
uniform float uBurst[2];  // stars born in the crush of a passage
uniform float uGain;
uniform float uInside;
uniform float uBandOn;    // the Milky Way round the Sun is a photograph: its stars here give way to it
out vec4 vColor;
out float vFront;
out float vDust;
out float vSharp;

float lum(vec3 c) { return dot(c, vec3(0.3, 0.5, 0.2)); }

void main() {
  ivec2 p = ivec2(position);
  int g, kind;
  kindOf(p, g, kind);
  vec3 x = texelFetch(uPos, p, 0).xyz;
  vec3 v = texelFetch(uVel, p, 0).xyz;
  vec3 d = x - uC[g];
  vec3 n = uN[g], e = uE[g], f = cross(n, e);
  float z = dot(d, n);
  vec3 flat3 = d - n * z;
  float R = length(flat3) + 1e-4;
  float dice = h1(seedOf(p, 20U));

  // Is the star still on its old round path? Where the discs are torn, the arms painted on them end.
  float vc = sqrt(max(-dot(pull(x, g), flat3 / R) * R, 1e-8));
  vec3 off = (v - uCv[g]) - cross(n, flat3 / R) * vc;
  float calm = 1.0 - smoothstep(0.16, 0.5, length(off) / vc);
  calm *= 1.0 - smoothstep(0.8, 2.2, abs(z));

  float th = atan(dot(flat3, f), dot(flat3, e));
  vec3 col;
  float light = 1.0;
  float arm = 0.0;
  if (g == 0) {
    float a = th - uTurn[0];
    vec2 q = R * vec2(cos(a), sin(a)) / 42.8;
    vec3 c = textureLod(uFace, vec2(0.5 - q.y, 0.5 + q.x), 0.6).rgb;
    // Its light against the mean at that distance from the centre.
    float mean = 0.012 + 0.62 * exp(-R / 5.2);
    float up = lum(c) / mean;
    arm = smoothstep(0.75, 1.7, up) * uHasFace;
    vec3 t = c / max(lum(c), 0.02);
    col = mix(vec3(1.0, 0.86, 0.7), t, 0.8 * uHasFace);
    light = mix(1.0, clamp(up, 0.12, 3.2), uHasFace);
  } else if (g == 1) {
    // Andromeda: wound tightly, with a ring of young stars ten kiloparsecs out (drawn after its photographs).
    float a = th - uTurn[1];
    float w = 2.0 * a - log(R) / 0.13;
    float fine = sin(3.0 * a + R * 2.1) * 0.35 + sin(7.0 * a - R * 3.7) * 0.25;
    float s = 0.5 + 0.5 * cos(w + fine);
    float ring = exp(-pow((R - 10.4 - 0.5 * sin(a + 1.0)) / 1.1, 2.0)) + 0.55 * exp(-pow((R - 14.6) / 1.3, 2.0)) + 0.35 * exp(-pow((R - 5.8) / 0.8, 2.0));
    arm = clamp(0.75 * pow(s, 2.5) * smoothstep(3.0, 8.0, R) + ring * (0.6 + 0.4 * sin(5.0 * a + fine * 4.0)), 0.0, 1.0);
    light = 0.5 + 1.7 * arm;
    col = mix(vec3(1.0, 0.83, 0.64), vec3(0.72, 0.82, 1.0), clamp(arm * 0.8 + (R - 9.0) * 0.03, 0.0, 1.0));
  } else {
    float a = th * 2.0 - R * 1.6;
    arm = smoothstep(0.0, 0.9, 0.5 + 0.5 * cos(a + 1.7 * sin(th * 3.0)));
    light = 0.6 + 1.1 * arm;
    col = mix(vec3(1.0, 0.9, 0.78), vec3(0.66, 0.8, 1.0), 0.35 + 0.5 * arm);
  }
  float burst = g < 2 ? uBurst[g] : 0.0;
  // The star's own colour, once its place in the disc says nothing any more.
  vec3 own = kind == 1 ? mix(vec3(1.0, 0.76, 0.52), vec3(1.0, 0.88, 0.72), dice) : mix(vec3(0.42, 0.62, 1.0), vec3(1.0, 0.9, 0.78), clamp(uAge * 1.3 + dice * 0.25, 0.0, 1.0));
  col = mix(own, col, calm);
  // Tails are drawn out of the discs' edges, where the gas and the young stars are: blue, and lit up by new ones.
  light = mix(kind == 2 ? 2.1 + 2.4 * burst : 0.38, light, calm);
  if (kind == 2) {
    light *= 1.0 + 1.5 * burst * calm;
    col = mix(col, vec3(0.5, 0.7, 1.0), 0.55 * burst);
  }
  // Where stars lie thinner each stands for a wider piece.
  float smoothR = 0.19 + 0.016 * min(length(d), 60.0) * (1.0 - calm * 0.5) * (1.0 + uAge);
  // Thrown out, they are dust of light, not discs out of focus.
  smoothR = min(smoothR * (1.0 + 0.5 * (1.0 - calm)), 0.62);
  vSharp = 0.0;
  vDust = 0.0;
  if (kind == 0) {
    col = vec3(1.0, 0.8, 0.56);
    light = g == 1 ? 1.9 : 1.6;
    smoothR = 0.11 + 0.05 * length(d);
  } else if (kind == 2) {
    light *= mix(0.35 + 1.0 * arm, 1.0, 1.0 - calm) * (1.0 - 0.75 * uAge);
  } else if (kind == 3) {
    // Clusters just born, pink where their light sets the gas aglow.
    float born = clamp(smoothstep(0.35, 0.8, arm) * calm + 0.25 * (1.0 - calm) + 0.6 * burst, 0.0, 1.0) * (1.0 - uAge);
    col = dice < 0.4 ? vec3(1.0, 0.36, 0.44) : vec3(0.6, 0.78, 1.0);
    light = born * (2.0 + 9.0 * dice * dice) * (1.0 + 0.6 * burst);
    vSharp = 1.0;
    smoothR = mix(0.05, 0.12, max(burst, 1.0 - calm));
  } else if (kind == 4) {
    vDust = mix(0.42, 0.25 + 1.5 * arm, calm) * (1.0 - uAge) * smoothstep(0.6, 3.0, R) * exp(-max(R - 9.0, 0.0) / 6.0);
    smoothR = mix(0.34, 0.2, calm);
    light = 0.0;
  }
  // Gas driven to the middle by the passage: a burst of births round the centre.
  if (kind != 4) {
    float core = burst * exp(-dot(d, d) / 7.0);
    light *= 1.0 + 1.6 * core;
    col = mix(col, vec3(0.78, 0.84, 1.0), 0.55 * core);
  }
  // A galaxy out of the way of the others keeps some stars of its edge very faint: their weight falls with the disc's own light.
  col = mix(col, vec3(1.0, 0.72, 0.47) * 0.9, 0.7 * uAge);

  vec4 at = uView * vec4(x, 1.0);
  gl_Position = uProj * at;
  float far = length(x - uEye);
  float want = 2.0 * smoothR * uFocal / far;
  float px = clamp(want, vSharp > 0.5 ? 1.6 : 1.35, uInside > 0.5 ? mix(18.0, 150.0, calm * (1.0 - uAge)) : mix(16.0, 72.0, calm));
  gl_PointSize = px;
  // The light of one star's worth, spread over the points it covers: a disc is as bright near as far.
  float unit = uFocal / far;
  float area = px * px;
  vColor = vec4(col * light * uGain * unit * unit / area, 1.0);
  vDust *= 0.055 * unit * unit / area * 1.6;
  if (uInside > 0.5) {
    float near = smoothstep(1.5, 6.0, far);
    if (g == 0) near *= 1.0 - uBandOn * max(calm, 1.0 - smoothstep(16.0, 26.0, R));
    vColor.rgb *= near;
    vDust *= near;
  }
  // On this side of its disc or behind it: dust in the middle dims only what lies behind.
  float side = z * dot(uEye - uC[g], n);
  vFront = uInside > 0.5 && g == 0 ? step(far, 3.5) : step(0.0, side);
  if (at.z > -0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
