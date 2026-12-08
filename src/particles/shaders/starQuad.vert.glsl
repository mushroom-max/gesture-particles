attribute vec3 aPosition;
attribute float aSize;
attribute float aPhase;
attribute float aSpeed;
attribute float aSeed;
attribute vec3 aColor;

uniform float uAspect;
uniform float uTanHalfFov;
uniform float uCameraZ;

varying vec2 vUv;
varying vec3 vColor;
varying float vSeed;
varying float vPhase;
varying float vSpeed;

void main() {
  // aPosition.xy 是屏幕归一化位置，z 是世界深度。
  float halfHeight = uTanHalfFov * (uCameraZ - aPosition.z);
  vec3 worldPosition = vec3(
    aPosition.x * halfHeight * uAspect,
    aPosition.y * halfHeight,
    aPosition.z
  );

  vec4 mvPosition = modelViewMatrix * vec4(worldPosition, 1.0);
  mvPosition.xy += position.xy * aSize;
  gl_Position = projectionMatrix * mvPosition;

  vUv = position.xy + 0.5;
  vColor = aColor;
  vSeed = aSeed;
  vPhase = aPhase;
  vSpeed = aSpeed;
}
