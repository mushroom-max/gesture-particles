attribute vec3 aStart;
attribute vec2 aDir;
attribute vec4 aMotion;
attribute vec4 aOrientation;
attribute vec4 aMisc;

#define aSpan aMotion.x
#define aSpeed aMotion.y
#define aPhase aMotion.z
#define aSwordScale aMotion.w
#define aTilt aOrientation.x
#define aSpin aOrientation.y
#define aDetail aOrientation.z
#define aTier aOrientation.w
#define aPart aMisc.x
#define aSize aMisc.y
#define aStretch aMisc.z
#define aSeed aMisc.w

uniform float uTime;
uniform float uPixelRatio;
uniform float uOpacity;
uniform float uBoost;
uniform float uDetail;
uniform vec3 uCold;
uniform vec3 uSilver;
uniform vec3 uGold;
uniform vec3 uCrimson;
uniform vec3 uGrip;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vPart;
varying float vStretch;
varying float vAngle;
varying float vSpark;

void main() {
  vec2 dir = normalize(aDir + vec2(0.0001));
  float t = fract(aPhase + uTime * aSpeed * (1.0 + uBoost * 3.0));

  // 路径两端淡入淡出，避免剑突然从屏幕边缘弹出。
  float edgeFade =
    smoothstep(0.0, 0.09, t) *
    (1.0 - smoothstep(0.91, 1.0, t));

  vec3 center = aStart + vec3(
    dir.x * (t - 0.5) * aSpan,
    dir.y * (t - 0.5) * aSpan,
    0.0
  );
  center.z += sin(t * 6.2831853 + aPhase * 8.0) * 0.22;

  float baseAngle = atan(dir.y, dir.x);
  float angle = baseAngle + sin(t * 3.5 + aPhase * 4.0) * 0.08;

  vec3 local = position;

  // 局部绕剑轴转一点，远看有“翻飞”的角度变化。
  float roll = aSpin * sin(uTime * 0.5 + aPhase * 7.0);
  float cr = cos(roll);
  float sr = sin(roll);
  local = vec3(
    local.x * cr - local.z * sr,
    local.y,
    local.x * sr + local.z * cr
  );
  local *= aSwordScale;

  vec2 perpendicular = vec2(-sin(angle), cos(angle));
  vec2 forward = vec2(cos(angle), sin(angle));
  vec3 worldPosition = center + vec3(
    perpendicular.x * local.x + forward.x * local.y,
    perpendicular.y * local.x + forward.y * local.y,
    local.z + local.x * aTilt
  );

  vec4 mvPosition = modelViewMatrix * vec4(worldPosition, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.5, 1.8);
  float tierScale = aTier < 0.5 ? 1.18 : aTier < 1.5 ? 0.92 : 0.62;
  gl_PointSize =
    aSize *
    uPixelRatio *
    depthScale *
    tierScale *
    (1.0 + uBoost * 0.12);
  gl_PointSize *= particleForceScale(aSeed);

  float detailFade = smoothstep(aDetail - 0.18, aDetail + 0.18, uDetail);
  float farPartFade =
    aTier > 1.5 && aPart > 2.4 && aPart < 6.6 ? 0.0 : 1.0;
  float tierAlpha = aTier < 0.5 ? 1.0 : aTier < 1.5 ? 0.72 : 0.42;
  float flicker = 0.76 + 0.24 * sin(uTime * 1.3 + aSeed * 21.0);

  vec3 color;

  if (aPart < 0.5) {
    color = mix(uCold, uSilver, smoothstep(0.06, 0.8, local.y));
  } else if (aPart < 1.5) {
    color = mix(uSilver, vec3(1.0), 0.55);
  } else if (aPart < 2.5) {
    color = mix(uGold, vec3(1.0, 0.92, 0.7), 0.3);
  } else if (aPart < 3.5) {
    color = uGold;
  } else if (aPart < 4.5) {
    color = uGrip;
  } else if (aPart < 6.5) {
    color = uCrimson;
  } else {
    color = mix(uSilver, uGold, 0.4);
  }

  color *= 0.9 + uBoost * 0.5;

  vColor = color;
  vAlpha =
    (aPart < 1.5 ? 0.62 : 0.5) *
    edgeFade *
    detailFade *
    farPartFade *
    tierAlpha *
    flicker *
    uOpacity *
    (0.9 + uBoost * 0.3);
  vSeed = aSeed;
  vPart = aPart;
  vStretch = aStretch * (aTier > 1.5 ? 1.5 : 1.0);
  vAngle = angle + (aPart > 2.5 && aPart < 4.5 ? 1.5707963 : 0.0);
  vSpark = aPart > 6.5 ? 0.8 : 0.0;
}
