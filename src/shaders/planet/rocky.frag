// Rocky, airless or thin-atmosphere bodies (Mercury, Mars; moons in Phase 3).
//
// - Albedo map in sRGB (decoded to linear by the sampler).
// - Relief: normals derived from the albedo's luminance gradient. Dark maria
//   and crater floors read as lower ground, which suits cratered worlds.
// - Lighting: Lambert blended with Lommel–Seeliger, so airless bodies get the
//   characteristic flat, evenly bright disk; a narrow twilight band.

#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_planet>
#include <space_value>

uniform sampler2D uMap;
uniform float uBumpStrength;
uniform float uLommel;
uniform vec3 uTint;
uniform vec3 uShadowLight;   // light bent into the planet's shadow by its air (the eclipsed Moon)
uniform float uHaze;         // opaque haze (Titan): evens out light and detail

varying vec2 vUv;
varying vec3 vObjPos;
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec3 vToEye;
varying vec3 vTangentW;

void main() {
  #include <logdepthbuf_fragment>
  if (cutAway(vObjPos)) discard;

  vec3 albedo = texture2D(uMap, vUv).rgb * uTint;

  vec3 L = normalize(uSunPosW - vPosW);
  vec3 V = normalize(vToEye);
  vec3 Ng = normalize(vNormalW);

  // Relief fades out once a texel is smaller than a couple of pixels, where
  // it could only alias.
  float texelsPerPx = length(fwidth(vUv * vec2(textureSize(uMap, 0))));
  float reliefFade = 1.0 - smoothstep(1.5, 4.0, texelsPerPx);
  vec3 nTs = bumpTangentNormal(uMap, vUv, normalize(vObjPos), uBumpStrength * reliefFade);
  // Closer than the map can follow: rough ground carries on below its last pixel.
  float fine = 1.0 - smoothstep(0.3, 1.1, texelsPerPx);
  if (fine > 0.01 && uHaze < 0.01) {
    vec3 p = normalize(vObjPos);
    vFoot = length(fwidth(p));
    float f = float(textureSize(uMap, 0).x) * 0.12;
    vec3 T;
    vec3 B;
    sphereTangents(p, T, B);
    float e = 0.35 / f;
    float h0 = vFbm(p * f, f, 5);
    vec2 g = vec2(vFbm((p + T * e) * f, f, 5), vFbm((p + B * e) * f, f, 5)) - h0;
    // Rough here, smooth there: even roughness reads as leather.
    float rough = smoothstep(0.35, 0.75, vFbm(p * f * 0.09 + 5.0, f * 0.09, 3));
    nTs = normalize(nTs + vec3(-g * (0.15 + 0.7 * rough) * fine, 0.0));
    albedo *= 1.0 + (h0 - 0.5) * 0.3 * fine;
  }
  vec3 N = applyTangentNormal(Ng, vTangentW, nTs);

  float day = softTerminator(dot(Ng, L), 0.03 + 0.22 * uHaze);
  float light = regolith(dot(N, L), dot(N, V), uLommel) * day * eclipse(vPosW);

  vec3 col = albedo * (uSunColor * uSunIntensity * light + uAmbient + starLight(vPosW, N));
  // Red, darker towards the middle of the shadow, a little bluish at its very edge (ozone).
  float deep = umbra(vPosW);
  if (deep > 0.0 && uShadowLight.r > 0.0) {
    vec3 bent = uShadowLight * mix(1.0, 0.3, deep) * smoothstep(0.0, 0.05, deep);
    bent = mix(bent, vec3(dot(bent, vec3(0.5))) * vec3(0.75, 0.95, 1.15), 0.55 * (1.0 - smoothstep(0.02, 0.16, deep)));
    col += albedo * bent * uSunIntensity * regolith(dot(N, L), dot(N, V), uLommel) * day;
  }
  col = applyHeat(col, albedo);
  gl_FragColor = vec4(col, 1.0);
}
