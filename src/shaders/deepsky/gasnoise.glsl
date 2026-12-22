// Tiling 3-D noise of the Galaxy's gas (src/galaxy/noise.ts), read on turned grids so no repeat shows.
precision highp float;
precision highp sampler3D;
uniform sampler3D uN;      // smooth fields
uniform sampler3D uFil;    // ridged threads
const mat3 TU = mat3(0.737, 0.328, 0.591, -0.591, 0.737, 0.328, -0.328, -0.591, 0.737);
const mat3 TV = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);
float F(vec3 p, float l) { return textureLod(uFil, TU * p * 0.123, max(l, 0.0)).x * 1.15; }
float F2(vec3 p, float l) { return textureLod(uFil, TV * p * 0.123 + 0.31, max(l, 0.0)).x * 1.15; }
vec3 N(vec3 p, float l) { return textureLod(uN, p, max(l, 0.0)).xyz - 0.5; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
