// Earth's cloud shell — a slightly larger sphere drawn after the surface.
//
// The map says how much cloud there is; here it also becomes a height. Close up the view ray is
// followed through the deck (parallax), edges are frayed by finer noise than the map holds, and a
// cloud standing between a point and the Sun darkens it, so storms read as towers and not as paint.
// Soft terminator with a warm tint as sunlight grazes the deck.

#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_planet>
#include <space_value>

uniform sampler2D uClouds;
uniform float uCloudOffset;
uniform float uOpacity;
uniform vec3 uTwilightTint;

varying vec2 vUv;
varying vec3 vObjPos;
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec3 vToEye;
varying vec3 vTangentW;

/** Thickness of the deck in radii: drawn some three times deeper than real, or it would never show. */
const float DEPTH = 0.0045;

float cloudAt(vec2 uv, float lod) {
  return textureLod(uClouds, uv, lod).r;
}

void main() {
  #include <logdepthbuf_fragment>
  if (cutAway(vObjPos)) discard;

  vec2 uv = vUv + vec2(uCloudOffset, 0.0);
  vec2 texels = fwidth(vUv * vec2(textureSize(uClouds, 0)));
  float perPx = max(length(texels), 1e-4);
  float lod = max(log2(perPx), 0.0);

  vec3 L = normalize(uSunPosW - vPosW);
  vec3 V = normalize(vToEye);
  vec3 N = normalize(vNormalW);
  vec3 East = normalize(vTangentW);
  vec3 North = cross(N, East);
  float NdotV = max(dot(N, V), 0.12);
  float NdotL = dot(N, L);

  vec3 p = normalize(vObjPos);
  float cosLat = max(length(p.xz), 0.05);
  vec2 perRad = vec2(1.0 / (6.2831853 * cosLat), 1.0 / 3.14159265);

  // Parallax matters only where the deck is a few pixels deep.
  float near = 1.0 - smoothstep(0.8, 3.0, perPx);
  float c = cloudAt(uv, lod);
  float h = c;
  if (near > 0.01) {
    vec2 slide = vec2(dot(V, East), dot(V, North)) / NdotV * perRad * DEPTH * near;
    // Where the ray meets the deck: two corrections are enough at this depth, and leave no steps.
    vec2 at = uv;
    for (int i = 0; i < 2; i++) at = uv - slide * (1.0 - textureLod(uClouds, at, lod + 1.0).r);
    uv = at;
    c = cloudAt(uv, lod);
    h = c;
    // Finer than the map: frayed edges and lumps.
    vFoot = length(fwidth(p));
    vec3 q = p * 420.0;
    float lumps = vFbm(q, 420.0, 4);
    float edge = 4.0 * c * (1.0 - c);
    c = clamp(c + (lumps - 0.5) * (0.12 + 0.5 * edge) * smoothstep(0.03, 0.3, c) * near, 0.0, 1.0);
    h = mix(h, h * (0.6 + 0.8 * lumps), near);
  }

  float alpha = smoothstep(0.08, 0.85, c) * uOpacity;
  if (alpha < 0.004) discard;

  // Cloud between here and the Sun.
  vec2 toSun = vec2(dot(L, East), dot(L, North)) / max(NdotL, 0.18) * perRad * DEPTH;
  float block = 0.0;
  for (int i = 1; i <= 2; i++) {
    float k = float(i) * 0.5;
    block = max(block, cloudAt(uv + toSun * k * 1.6, lod + 0.5) - h - k * 0.35);
  }
  float relief = c - cloudAt(uv + toSun * 0.7, lod + 0.5);
  float shade = (1.0 - 0.55 * smoothstep(0.0, 0.35, block)) * clamp(1.0 + relief * 0.75, 0.55, 1.25);

  // The Moon's shadow falls on the clouds as on the ground below them.
  float lit = softTerminator(NdotL, 0.08) * (0.25 + 0.75 * max(NdotL, 0.0)) * eclipse(vPosW);
  // Grazing light is redder (longer path through the atmosphere).
  float grazing = 1.0 - smoothstep(0.0, 0.35, NdotL);
  vec3 tint = mix(vec3(1.0), uTwilightTint, grazing * step(-0.1, NdotL));
  // Shaded cloud is lit by the sky: bluish grey.
  tint *= mix(vec3(0.62, 0.74, 0.95), vec3(1.0), clamp(shade, 0.0, 1.0));

  // Thicker clouds look brighter; edges and thin veils a touch grey.
  float density = mix(0.72, 1.0, c);
  vec3 col = tint * uSunColor * uSunIntensity * lit * density * shade + uAmbient * 2.0;

  // Edge-on views: clouds thicken towards the limb.
  float limb = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  alpha = clamp(alpha * (1.0 + limb * 0.8), 0.0, 1.0);

  gl_FragColor = vec4(col * alpha, alpha);
}
