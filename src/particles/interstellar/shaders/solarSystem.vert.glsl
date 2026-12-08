attribute vec3 aColor;
attribute vec4 aOrbit;
attribute vec4 aPlanet;
attribute vec4 aFlags;
attribute vec4 aMisc;
attribute float aTrailOffset;

#define aOrbitRadius aOrbit.x
#define aOrbitAngle aOrbit.y
#define aOrbitSpeed aOrbit.z
#define aOrbitHeight aOrbit.w
#define aOrbitZ aPlanet.x
#define aPlanetRadius aPlanet.y
#define aTiltX aPlanet.z
#define aTiltZ aPlanet.w
#define aPlanetId aFlags.x
#define aAtmosphere aFlags.y
#define aRing aFlags.z
#define aTrail aFlags.w
#define aSize aMisc.x
#define aDetail aMisc.y
#define aSpark aMisc.z
#define aSeed aMisc.w

uniform float uTime;
uniform float uPixelRatio;
uniform float uOpacity;
uniform float uDetail;
uniform float uPush;
uniform float uGather;
uniform float uSpread;
uniform float uWarp;
uniform float uFocusPlanet;
uniform vec3 uFocus;
uniform vec3 uCold;
uniform vec3 uGold;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vStretch;
varying float vAngle;
varying float vSpark;

void main() {
  float focusMask =
    1.0 - step(0.6, abs(aPlanetId - uFocusPlanet));
  float orbitAngle =
    aOrbitAngle +
    uTime * aOrbitSpeed * (1.0 + uGather * 3.2);

  float orbitRadius =
    aOrbitRadius *
    (1.0 - uGather * 0.32) *
    (1.0 + uSpread * 0.1) *
    (1.0 + uPush * 0.08);

  vec3 center = vec3(
    cos(orbitAngle) * orbitRadius,
    aOrbitHeight + sin(orbitAngle) * orbitRadius * 0.32,
    aOrbitZ
  );

  // 聚焦行星时把它从轨道上拉到镜头前，确保手指数选中的星体真的可见。
  vec3 focusCenter = vec3(0.0, 0.18, 0.85);
  center = mix(center, focusCenter, focusMask * 0.88);

  vec3 local = vec3(0.0);
  float pointAngle = orbitAngle;

  if (aTrail > 0.5) {
    float trailAngle =
      aOrbitAngle +
      uTime * aOrbitSpeed +
      aTrailOffset;
    center = vec3(
      cos(trailAngle) * orbitRadius,
      aOrbitHeight + sin(trailAngle) * orbitRadius * 0.32,
      aOrbitZ
    );
    pointAngle = trailAngle;
  } else {
    // 整个天体共享一个自转相位，避免每个粒子各转各的。
    float spin = uTime * (0.06 + aOrbitSpeed * 0.6);
    pointAngle = spin;
    float cSpin = cos(spin);
    float sSpin = sin(spin);
    local = position * aPlanetRadius * (1.0 + uPush * 0.52 + focusMask * 0.52);
    local = vec3(
      local.x * cSpin - local.z * sSpin,
      local.y,
      local.x * sSpin + local.z * cSpin
    );

    float cx = cos(aTiltX);
    float sx = sin(aTiltX);
    local = vec3(
      local.x,
      local.y * cx - local.z * sx,
      local.y * sx + local.z * cx
    );

    float cz = cos(aTiltZ);
    float sz = sin(aTiltZ);
    local = vec3(
      local.x * cz - local.y * sz,
      local.x * sz + local.y * cz,
      local.z
    );
  }

  vec3 worldPosition = uFocus + center + local;
  vec4 mvPosition = modelViewMatrix * vec4(worldPosition, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.5, 1.75);
  float typeScale =
    aTrail > 0.5 ? 0.68 :
    aAtmosphere > 0.5 ? 1.25 :
    aRing > 0.5 ? 0.9 : 1.0;
  gl_PointSize =
    aSize *
    uPixelRatio *
    depthScale *
    typeScale *
    (1.0 + uPush * 0.18 + focusMask * 0.42);
  gl_PointSize *= particleForceScale(aSeed);

  float detailFade = smoothstep(aDetail - 0.15, aDetail + 0.15, uDetail);
  float typeAlpha =
    aTrail > 0.5 ? 0.26 :
    aAtmosphere > 0.5 ? 0.22 :
    aRing > 0.5 ? 0.76 : 0.46;

  float twinkle = 0.82 + 0.18 * sin(uTime * 0.8 + aSeed * 17.0);

  vColor =
    aColor *
    (1.0 + focusMask * 0.55 + uPush * 0.24 + uGather * 0.12);
  vColor = mix(vColor, uGold, focusMask * 0.12);
  vColor += uCold * aAtmosphere * 0.06;

  vAlpha =
    typeAlpha *
    detailFade *
    twinkle *
    uOpacity *
    (aTrail > 0.5 ? 1.0 : 0.86 + focusMask * 0.16);
  vSeed = aSeed;
  vStretch = aTrail > 0.5 ? 2.2 : aRing > 0.5 ? 1.35 : 1.0;
  vAngle = pointAngle;
  vSpark = aSpark + focusMask * 0.12;
}
