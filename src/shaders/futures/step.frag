precision highp float;
precision highp int;
//COMMON
uniform sampler2D uPos;
uniform sampler2D uVel;
uniform float uDt;
layout(location = 0) out vec4 oPos;
layout(location = 1) out vec4 oVel;

/** Half a way, the pull there, the other half: run backwards it comes back to where it began. */
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 x = texelFetch(uPos, p, 0).xyz;
  vec3 v = texelFetch(uVel, p, 0).xyz;
  x += v * uDt * 0.5;
  v += field(x) * uDt;
  x += v * uDt * 0.5;
  oPos = vec4(x, 1.0);
  oVel = vec4(v, 0.0);
}
