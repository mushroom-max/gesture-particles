attribute vec3 aPosition;
attribute vec2 aDir;
attribute float aLength;
attribute float aWidth;
attribute float aLife;
attribute float aSeed;
attribute float aTint;

varying vec2 vUv;
varying float vLife;
varying float vSeed;
varying float vTint;

void main() {
  vec2 corner = position.xy;
  vec2 dir = normalize(aDir + vec2(0.0001));
  vec2 perpendicular = vec2(-dir.y, dir.x);
  float along = corner.x + 0.5;
  float widthScale = mix(0.4, 1.0, along);

  vec3 worldPosition = aPosition + vec3(
    dir.x * (corner.x - 0.5) * aLength +
      perpendicular.x * corner.y * aWidth * widthScale,
    dir.y * (corner.x - 0.5) * aLength +
      perpendicular.y * corner.y * aWidth * widthScale,
    0.0
  );

  vec4 mvPosition = modelViewMatrix * vec4(worldPosition, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  vUv = corner + 0.5;
  vLife = aLife;
  vSeed = aSeed;
  vTint = aTint;
}
