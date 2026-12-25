// Four numbers for the whole picture: each sun on the ground, the sky on the ground, and how far the eye opens.
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uDome;
uniform sampler2D uLast;
uniform float uEase;
uniform vec2 uDark;          // most the eye opens; how bright the picture is made
uniform float uAhead;        // where it looks (azimuth)
uniform float uRidge;        // how high the hills stand where the star goes down
uniform vec3 uShine;         // the ground's own glow
void main() {
  int i = int(gl_FragCoord.x);
  if (i < 2) {
    Eight star = reach(max(uEye, 0.0), uStarAt[i].y, uWide[i]);
    fragColor = vec4(i < uSuns ? max(inside(toEye(star, i)), vec3(0.0)) * uPre : vec3(0.0), 1.0);
    return;
  }
  vec3 all = vec3(0.0), front = vec3(0.0);
  float mean = 0.0;
  float w = 0.0;
  for (int a = 0; a < 24; a++) for (int e = 0; e < 8; e++) {
    vec2 q = (vec2(a, e) + 0.5) / vec2(24.0, 8.0);
    float el = q.y * q.y * PI * 0.5;
    vec3 c = textureLod(uDome, q, 0.0).rgb;
    float solid = cos(el) * PI * q.y * (2.0 * PI / 24.0 / 8.0);
    all += c * sin(el) * solid;
    float g = exp(-pow((q.y - 0.34) / 0.3, 2.0)) * exp(3.0 * (cos(q.x * 2.0 * PI - uAhead) - 1.0));
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    front += log(max(l, 1e-7)) * g;
    mean += l * g;
    w += g;
  }
  if (i == 2) { fragColor = vec4(all, 1.0); return; }
  Eight star = reach(max(uEye, 0.0), uStarAt[0].y, uWide[0]);
  float day = dot(max(toEye(star, 0), vec3(0.0)), vec3(0.2126, 0.7152, 0.0722)) * uPre * max(uStarAt[0].y, 0.22) * 0.05 * smoothstep(-0.012, 0.012, uStarAt[0].y - uRidge);
  float seen = mix(exp(front.r / w), mean / w, 0.4) + day + dot(uShine, vec3(0.3, 0.5, 0.2));
  float want = min(uDark.y / max(seen, 1e-9), uDark.x / uPre);
  // In stops above the light that was used, so that a change of uPre does not blink.
  float last = texelFetch(uLast, ivec2(3, 0), 0).r;
  float open = log2(want * uPre);
  fragColor = vec4(uEase >= 1.0 ? open : mix(last, open, uEase), 0.0, 0.0, 1.0);
}
