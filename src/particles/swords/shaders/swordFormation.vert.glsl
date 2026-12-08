attribute vec4 aOrbitData;
attribute vec4 aSwordData;
attribute vec4 aFxData;
attribute vec4 aMisc;
attribute vec2 aMeta;

#define aOrbit aOrbitData.x
#define aRadius aOrbitData.y
#define aHeight aOrbitData.z
#define aDepth aOrbitData.w
#define aSwordScale aSwordData.x
#define aPhase aSwordData.y
#define aDirBias aSwordData.z
#define aTilt aSwordData.w
#define aRuneSeed aFxData.x
#define aTasselPhase aFxData.y
#define aScatterAngle aFxData.z
#define aScatterDist aFxData.w
#define aPart aMisc.x
#define aSize aMisc.y
#define aStretch aMisc.z
#define aSeed aMisc.w
#define aDetail aMeta.x
#define aTier aMeta.y

uniform vec3 uCenter;
uniform float uRadiusScale;
uniform float uSpinAngle;
uniform float uScatter;
uniform float uOpacity;
uniform float uGather;
uniform float uSpread;
uniform float uPush;
uniform float uDetail;
uniform float uModeA;
uniform float uModeB;
uniform float uMorph;
uniform float uPixelRatio;
uniform float uTime;

uniform vec3 uCold;
uniform vec3 uSilver;
uniform vec3 uGold;
uniform vec3 uBronze;
uniform vec3 uCrimson;
uniform vec3 uGrip;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vPart;
varying float vStretch;
varying float vAngle;
varying float vSpark;

const float PI2 = 6.28318530718;

vec3 swordCenter(
  float mode,
  float orbitA,
  float radiusA,
  float heightA,
  float depthA,
  float phaseA,
  out vec2 dir,
  out float tilt
) {
  float angle;
  float r;
  vec3 center;

  if (mode < 0.5) {
    // 环阵：大环，长剑沿切线方向旋转。
    angle = orbitA + uSpinAngle;
    r = radiusA * uRadiusScale * (0.9 + 0.2 * sin(orbitA * 3.0 + phaseA));
    center = vec3(cos(angle) * r, sin(angle) * r * 0.7, depthA);
    dir = normalize(
      vec2(-sin(angle), cos(angle)) +
      normalize(center.xy + vec2(0.001)) * 0.3
    );
    tilt = 0.2;
  } else if (mode < 1.5) {
    // 螺旋：剑尖沿对数螺旋外扫。
    angle = orbitA + uSpinAngle * 1.35 + radiusA * 1.8;
    r = (0.28 + radiusA * 0.88) * uRadiusScale;
    center = vec3(
      cos(angle) * r,
      sin(angle) * r * 0.74,
      depthA + sin(angle * 2.0) * 0.24
    );
    dir = normalize(
      vec2(-sin(angle), cos(angle)) +
      vec2(cos(angle), sin(angle)) * 0.52
    );
    tilt = 0.32;
  } else if (mode < 2.5) {
    // 穹顶：剑尖从半球壳向外指。
    angle = orbitA + uSpinAngle * 0.45;
    float phi = mix(0.12, 1.5, fract(radiusA * 0.72 + phaseA * 0.11));
    r = (0.85 + radiusA * 0.9) * uRadiusScale;
    center = vec3(
      sin(phi) * cos(angle) * r,
      cos(phi) * r * 0.9 - 0.15,
      sin(phi) * sin(angle) * r * 0.68 + depthA * 0.5
    );
    dir = normalize(
      vec2(cos(angle) * sin(phi), cos(phi) * 0.8 + 0.1)
    );
    tilt = 0.5;
  } else if (mode < 3.5) {
    // 剑墙：规则网格，朝向交错，像悬在空中的剑匣。
    float u = fract(orbitA / PI2);
    float row = floor(u * 7.0);
    float col = fract(u * 7.0);
    center = vec3(
      (col * 2.0 - 1.0) * 2.55,
      (row / 6.0 * 2.0 - 1.0) * 1.8,
      depthA * 0.7 + (col - 0.5) * 0.3
    );
    dir = normalize(vec2((col - 0.5) * 0.18, row < 3.5 ? 1.0 : -1.0));
    tilt = 0.12;
  } else if (mode < 4.5) {
    // 剑旋涡：垂直漏斗，底部密、顶部疏。
    float h = clamp(heightA * 0.5 + 0.5, 0.0, 1.0);
    angle = orbitA + uSpinAngle * 2.0 + h * 1.6;
    r = (0.3 + radiusA * 0.95) * (1.0 - h * 0.3) * uRadiusScale;
    center = vec3(
      cos(angle) * r,
      h * 3.2 - 1.6,
      sin(angle) * r * 0.72 + depthA * 0.6
    );
    dir = normalize(
      vec2(-sin(angle), cos(angle)) + vec2(0.0, 0.7)
    );
    tilt = 0.42;
  } else {
    // 剑暴：不规则全屏乱飞，方向随时间和相位变化。
    angle = orbitA * 2.7 + uSpinAngle * 0.7 + phaseA * 6.2831853;
    r = (0.3 + fract(radiusA * 3.1 + phaseA) * 2.7) * uRadiusScale;
    center = vec3(
      cos(angle) * r + sin(angle * 2.3) * 0.35,
      sin(angle * 1.8) * 1.75,
      sin(angle * 1.3) * 1.5 + depthA
    );
    dir = normalize(
      vec2(cos(angle * 2.1), sin(angle * 1.9)) + vec2(0.001)
    );
    tilt = 0.85;
  }

  // 收拢 / 扩张 / 前推：三个连续量叠加在形态上。
  center.xy *= uSpread;
  center.xy *= 1.0 - uGather * 0.28;
  center.z *= 1.0 - uGather * 0.3;
  center.xy *= 1.0 + uPush * 0.16;
  center.z += uPush * 0.55;

  return center;
}

void main() {
  vec2 dirA;
  vec2 dirB;
  float tiltA;
  float tiltB;
  vec3 centerA = swordCenter(
    uModeA, aOrbit, aRadius, aHeight, aDepth, aPhase, dirA, tiltA
  );
  vec3 centerB = swordCenter(
    uModeB, aOrbit, aRadius, aHeight, aDepth, aPhase, dirB, tiltB
  );

  float morph = clamp(uMorph, 0.0, 1.0);
  vec3 center = mix(centerA, centerB, morph);
  vec2 dir = normalize(mix(dirA, dirB, morph) + vec2(0.0001));
  float tilt = mix(tiltA, tiltB, morph);

  // 剑穗/剑柄的朝向偏移，让整把剑不是一个死平面。
  float dirAngle = atan(dir.y, dir.x) + aDirBias;

  // 剑阵散开：每把剑沿自己的散射方向飞出，z 轴也散开。
  vec2 scatterDir = vec2(cos(aScatterAngle), sin(aScatterAngle));
  center.xy += scatterDir * uScatter * aScatterDist * (0.65 + aRadius * 0.4);
  center.z += (aSeed - 0.5) * uScatter * 1.3;

  vec3 local = position;

  // 剑穗比剑身更软，随时间轻微摆动；手速越快越飘。
  if (aPart > 5.5 && aPart < 6.5) {
    float sway = sin(uTime * 2.1 + aTasselPhase + local.y * 11.0);
    local.x += sway * 0.045 * (-local.y);
    local.z += cos(uTime * 1.7 + aTasselPhase + local.y * 8.0) * 0.03 * (-local.y);
  }

  local *= aSwordScale;

  vec2 perpendicular = vec2(-dir.y, dir.x);
  vec3 worldPosition = center + vec3(
    perpendicular.x * local.x + dir.x * local.y,
    perpendicular.y * local.x + dir.y * local.y,
    local.z + local.x * tilt
  );

  vec4 mvPosition = modelViewMatrix * vec4(worldPosition, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.5, 1.65);
  float tierScale = aTier < 0.5 ? 1.28 : aTier < 1.5 ? 1.0 : 0.72;
  gl_PointSize =
    aSize *
    uPixelRatio *
    depthScale *
    tierScale *
    (0.9 + uPush * 0.18 + uGather * 0.1);
  gl_PointSize *= particleForceScale(aSeed);

  float twinkle = 0.72 + 0.28 * sin(uTime * (0.7 + aSeed * 1.3) + aSeed * 19.0);
  float detailFade = smoothstep(aDetail - 0.16, aDetail + 0.16, uDetail);
  float tierAlpha = aTier < 0.5 ? 1.0 : aTier < 1.5 ? 0.82 : 0.55;
  float depthFade = clamp(0.62 + worldPosition.z * 0.16, 0.42, 1.0);

  vec3 color;

  if (aPart < 0.5) {
    color = mix(uCold, uSilver, smoothstep(0.06, 0.8, local.y));
    color += uGold * smoothstep(0.86, 1.0, local.y) * 0.18;
  } else if (aPart < 1.5) {
    color = mix(uSilver, vec3(1.0), 0.58);
  } else if (aPart < 2.5) {
    color = mix(uGold, vec3(1.0, 0.91, 0.68), 0.3 + aRuneSeed * 0.2);
  } else if (aPart < 3.5) {
    color = mix(uGold, uBronze, smoothstep(0.0, 0.2, abs(local.x)));
  } else if (aPart < 4.5) {
    color = mix(uGrip, uBronze, 0.18);
  } else if (aPart < 5.5) {
    color = mix(uGold, uSilver, 0.18);
  } else if (aPart < 6.5) {
    color = uCrimson;
  } else {
    color = mix(uSilver, uGold, 0.42);
  }

  color *= 0.82 + uGather * 0.32 + uPush * 0.22 + twinkle * 0.1;

  float baseAlpha;

  if (aPart < 0.5) {
    baseAlpha = 0.56;
  } else if (aPart < 1.5) {
    baseAlpha = 0.88;
  } else if (aPart < 2.5) {
    baseAlpha = 0.82;
  } else if (aPart < 3.5) {
    baseAlpha = 0.76;
  } else if (aPart < 4.5) {
    baseAlpha = 0.56;
  } else if (aPart < 5.5) {
    baseAlpha = 0.8;
  } else if (aPart < 6.5) {
    baseAlpha = 0.7;
  } else {
    baseAlpha = 0.96;
  }

  vColor = color;
  vAlpha =
    baseAlpha *
    detailFade *
    tierAlpha *
    depthFade *
    twinkle *
    uOpacity *
    (0.9 + uGather * 0.25);
  vSeed = aSeed;
  vPart = aPart;
  vStretch = aStretch * (aTier < 0.5 ? 1.15 : 1.0);
  vAngle = dirAngle + (aPart > 2.5 && aPart < 4.5 ? 1.5707963 : 0.0);
  vSpark = aPart > 6.5 ? 1.0 : aPart > 1.5 && aPart < 2.5 ? 0.55 : 0.0;
}
