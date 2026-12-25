precision highp float;
in vec4 vColor;
in float vFront;
in float vDust;
in float vSharp;
layout(location = 0) out vec4 oBack;
layout(location = 1) out vec4 oFront; // and the dust's depth
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  float w = (1.0 - r2) * (1.0 - r2) * 2.4;
  oBack = vec4(vColor.rgb * w * (1.0 - vFront), 0.0);
  oFront = vec4(vColor.rgb * w * vFront, vDust * w);
}
