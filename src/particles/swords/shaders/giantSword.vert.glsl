attribute float aPart;
attribute float aSize;
attribute float aStretch;
attribute float aSeed;
attribute float aDetail;

uniform float uTime;
uniform float uPixelRatio;
uniform float uReveal;
uniform float uDissolve;
uniform float uSlash;
uniform float uOpacity;
uniform vec3 uCold;
uniform vec3 uSilver;
uniform vec3 uGold;
uniform vec3 uBronze;
uniform vec3 uCrimson;
uniform vec3 uGrip;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vStretch;
varying float vAngle;
varying float vSpark;
varying float vRevealEdge;

void main() {
  vec3 local = position;

  // 崩解时沿随机方向飞散。
  float scatter = uDissolve * (0.8 + aSeed * 2.6);
  local += vec3(
    sin(aSeed * 41.0 + local.y * 2.3) * scatter,
    cos(aSeed * 27.0 + local.x * 3.1) * scatter * 0.6,
    sin(aSeed * 53.0 + local.y * 1.7) * scatter * 1.2
  );

  vec4 mvPosition = modelViewMatrix * vec4(local, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.5, 1.7);
  gl_PointSize =
    aSize *
    uPixelRatio *
    depthScale *
    (1.0 + uSlash * 0.22);
  gl_PointSize *= particleForceScale(aSeed);

  float twinkle = 0.74 + 0.26 * sin(uTime * 1.2 + aSeed * 23.0);
  float detailFade = smoothstep(aDetail - 0.2, aDetail + 0.2, 0.92);

  vec3 color;

  if (aPart < 0.5) {
    color = mix(uCold, uSilver, smoothstep(0.06, 0.82, local.y / 7.5));
    color = mix(color, uGold, smoothstep(6.2, 7.5, local.y) * 0.22);
  } else if (aPart < 1.5) {
    color = mix(uSilver, vec3(1.0), 0.6);
  } else if (aPart < 2.5) {
    color = mix(uGold, vec3(1.0, 0.94, 0.76), 0.35);
  } else if (aPart < 3.5) {
    color = mix(uGold, uBronze, 0.4);
  } else if (aPart < 4.5) {
    color = mix(uGrip, uBronze, 0.22);
  } else if (aPart < 5.5) {
    color = mix(uGold, uSilver, 0.2);
  } else if (aPart < 6.5) {
    color = uCrimson;
  } else {
    color = mix(uSilver, uGold, 0.45);
  }

  color *= 0.95 + uSlash * 0.5;
  float revealEdge = mix(-1.8, 7.8, clamp(uReveal, 0.0, 1.0));
  float revealMask = smoothstep(local.y - 0.6, local.y + 0.2, revealEdge);
  float leadingEdge = 1.0 - smoothstep(0.0, 0.55, abs(revealEdge - local.y));

  float baseAlpha;

  if (aPart < 0.5) {
    baseAlpha = 0.5;
  } else if (aPart < 1.5) {
    baseAlpha = 0.82;
  } else if (aPart < 2.5) {
    baseAlpha = 0.8;
  } else if (aPart < 3.5) {
    baseAlpha = 0.72;
  } else if (aPart < 4.5) {
    baseAlpha = 0.52;
  } else if (aPart < 5.5) {
    baseAlpha = 0.8;
  } else if (aPart < 6.5) {
    baseAlpha = 0.66;
  } else {
    baseAlpha = 1.0;
  }

  vColor = color + vec3(0.9, 0.97, 1.0) * leadingEdge * 0.5;
  vAlpha =
    baseAlpha *
    detailFade *
    revealMask *
    (1.0 - uDissolve * 0.9) *
    twinkle *
    uOpacity *
    (0.9 + uSlash * 0.3);
  vSeed = aSeed;
  vStretch = aStretch;
  vAngle = aPart > 2.5 && aPart < 4.5 ? 0.0 : 1.5707963;
  vSpark = aPart > 6.5 ? 1.0 : aPart > 1.5 && aPart < 2.5 ? 0.7 : 0.0;
  vRevealEdge = leadingEdge;
}
