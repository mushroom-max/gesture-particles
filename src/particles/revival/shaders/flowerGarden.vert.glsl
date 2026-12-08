attribute vec3 aClosed;
attribute vec3 aColor;
attribute vec4 aMisc;
attribute vec4 aMisc2;
attribute vec3 aFlowerOffset;
attribute vec3 aFlower;

#define aSize aMisc.x
#define aPart aMisc.y
#define aStretch aMisc.z
#define aSpark aMisc.w
#define aDetail aMisc2.x
#define aAngle aMisc2.y
#define aSpecies aMisc2.z
#define aSeed aMisc2.w
#define aFlowerScale aFlower.x
#define aFlowerRotation aFlower.y
#define aFlowerPhase aFlower.z

uniform float uTime;
uniform float uPixelRatio;
uniform float uOpacity;
uniform float uAlphaScale;
uniform float uDetail;
uniform float uPush;
uniform float uScale;
uniform vec2 uWind;
uniform vec3 uFocus;
uniform float uBloom0;
uniform float uBloom1;
uniform float uBloom2;
uniform float uBloom3;
uniform float uBloom4;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vPart;
varying float vStretch;
varying float vAngle;
varying float vSpark;

void main() {
  float bloom = uBloom0;

  if (aSpecies > 0.5) bloom = uBloom1;
  if (aSpecies > 1.5) bloom = uBloom2;
  if (aSpecies > 2.5) bloom = uBloom3;
  if (aSpecies > 3.5) bloom = uBloom4;

  bloom = clamp(bloom, 0.0, 1.15);
  float unfold = smoothstep(0.02, 0.55, bloom);

  // 结构件（茎/叶/叶脉）不跟着花瓣收拢；花瓣从 closed 位置展开。
  float structural = (aPart > 4.5 && aPart < 7.5) ? 1.0 : 0.0;
  vec3 local = mix(aClosed, position, unfold);

  float flutter =
    sin(uTime * 1.15 + aSeed * 23.0 + aFlowerPhase + local.y * 2.2) *
    (1.0 - structural) *
    unfold;

  local.x += flutter * 0.012;
  local.z += cos(uTime * 0.93 + aSeed * 17.0 + aFlowerPhase) * 0.009 * (1.0 - structural);
  local.y += sin(uTime * 0.7 + aFlowerPhase + aSeed * 9.0) * 0.005 * structural;

  float growth = mix(0.8, 1.0, unfold);
  local *= aFlowerScale * uScale * growth * (1.0 + uPush * 0.26);

  float rotation =
    aFlowerRotation + sin(uTime * 0.18 + aFlowerPhase) * 0.02;
  float c = cos(rotation);
  float s = sin(rotation);

  // 花冠在 XY 平面面向镜头；绕 Z 自转，再绕 Y 轻微倾斜产生厚度。
  vec3 rotated = vec3(
    c * local.x - s * local.y,
    s * local.x + c * local.y,
    local.z
  );
  float tilt = sin(aFlowerPhase) * 0.11;
  float ct = cos(tilt);
  float st = sin(tilt);
  rotated = vec3(
    ct * rotated.x + st * rotated.z,
    rotated.y,
    -st * rotated.x + ct * rotated.z
  );

  vec3 offset = uFocus + aFlowerOffset * uScale;
  vec3 worldPosition = offset + rotated;

  worldPosition.xy += uWind * (0.02 + length(local.xy) * 0.012);

  vec4 mvPosition = modelViewMatrix * vec4(worldPosition, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.52, 1.7);
  gl_PointSize =
    aSize *
    uPixelRatio *
    depthScale *
    (0.85 + aFlowerScale * 0.08) *
    (0.9 + uPush * 0.16);
  gl_PointSize *= particleForceScale(aSeed);

  float detailFade = smoothstep(aDetail - 0.16, aDetail + 0.16, uDetail);
  float unfoldAlpha = mix(0.72, 1.0, unfold);
  float twinkle = 0.86 + 0.14 * sin(uTime * 0.9 + aSeed * 19.0);

  float baseAlpha;

  if (aPart < 0.5) {
    baseAlpha = 0.4;
  } else if (aPart < 1.5) {
    baseAlpha = 0.7;
  } else if (aPart < 2.5) {
    baseAlpha = 0.55;
  } else if (aPart < 3.5) {
    baseAlpha = 0.55;
  } else if (aPart < 4.5) {
    baseAlpha = 0.88;
  } else if (aPart < 5.5) {
    baseAlpha = 0.35;
  } else if (aPart < 6.5) {
    baseAlpha = 0.38;
  } else if (aPart < 7.5) {
    baseAlpha = 0.66;
  } else if (aPart < 8.5) {
    baseAlpha = 0.55;
  } else {
    baseAlpha = 0.8;
  }

  vColor = aColor * (1.04 + uPush * 0.1);
  vAlpha =
    baseAlpha *
    uAlphaScale *
    detailFade *
    unfoldAlpha *
    twinkle *
    uOpacity;
  vSeed = aSeed;
  vPart = aPart;
  vStretch = aStretch;
  vAngle = aAngle + rotation;
  vSpark = aSpark;
}
