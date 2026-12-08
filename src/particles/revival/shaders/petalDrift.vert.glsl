attribute vec3 aOffset;
attribute float aSizeX;
attribute float aSizeY;
attribute float aPhase;
attribute float aSpin;
attribute float aRise;
attribute float aSeed;
attribute vec3 aColor;
attribute float aSpecies;
attribute float aOpacity;

uniform float uTime;
uniform float uOpacity;
uniform float uBurst;
uniform vec3 uWind;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vSpecies;

void main() {
  float cycle = mod(uTime * aRise * (1.0 + uBurst * 1.6) + aPhase, 1.18);
  float rise = mix(-1.3, 1.3, cycle);

  vec3 center = aOffset;
  center.y += rise;
  center.x += sin(cycle * 8.2 + aSeed * 6.28) * (0.1 + uBurst * 0.28);
  center.z += cos(cycle * 6.0 + aSeed * 4.0) * 0.12;
  center.xy += uWind.xy * (0.018 + aSeed * 0.012);

  float edgeFade =
    smoothstep(0.0, 0.12, cycle) *
    (1.0 - smoothstep(0.86, 1.0, cycle));

  float angle = aSpin + uTime * (0.5 + uBurst * 1.4) + aSeed * 6.28;
  float c = cos(angle);
  float s = sin(angle);
  vec2 corner = position.xy * vec2(aSizeX, aSizeY);
  vec2 rotated = vec2(
    corner.x * c - corner.y * s,
    corner.x * s + corner.y * c
  );

  vec4 mvPosition = modelViewMatrix * vec4(center, 1.0);
  mvPosition.xy += rotated;
  gl_Position = projectionMatrix * mvPosition;

  vUv = position.xy + 0.5;
  vColor = aColor;
  vAlpha =
    aOpacity *
    uOpacity *
    edgeFade *
    (1.0 + uBurst * 0.45);
  vSeed = aSeed;
  vSpecies = aSpecies;
}
