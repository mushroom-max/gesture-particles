attribute float aAngle;
attribute float aRadius;
attribute float aHeight;
attribute float aSize;
attribute float aPhase;
attribute float aSpeed;
attribute float aSeed;

uniform vec3 uCenter;
uniform float uTime;
uniform float uGather;
uniform float uTunnel;
uniform float uPixelRatio;
uniform vec3 uCyan;
uniform vec3 uPurple;
uniform vec3 uBlue;
uniform float uOpacity;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

void main() {
  float rBase = aRadius;
  float gather = uGather;
  float r = rBase * (1.0 - gather * 0.58);

  float angle =
    aAngle +
    uTime * aSpeed * (1.0 + gather * 2.6) +
    aRadius * 1.9 +
    gather * 0.9 * (aSeed * 2.0 - 1.0);

  float tilt = 0.36;
  float x = cos(angle) * r;
  float y = sin(angle) * r * cos(tilt) - aHeight * sin(tilt);
  float z = sin(angle) * r * sin(tilt) + aHeight * cos(tilt);
  z *= 1.0 + uTunnel * 0.75;

  vec3 worldPosition = uCenter + vec3(x, y, z);
  vec4 mvPosition = modelViewMatrix * vec4(worldPosition, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depthScale = clamp(6.0 / max(-mvPosition.z, 0.1), 0.55, 1.55);
  float inner = 1.0 - smoothstep(0.1, 1.7, rBase);

  gl_PointSize =
    aSize *
    uPixelRatio *
    depthScale *
    (0.9 + inner * 0.75) *
    (1.0 + gather * 0.32);
  gl_PointSize *= particleForceScale(aSeed);

  vec3 color = mix(uCyan, uPurple, smoothstep(0.1, 0.82, rBase));
  color = mix(color, uBlue, smoothstep(1.15, 2.1, rBase));

  vColor = color * (0.85 + inner * 0.8 + gather * 0.35);
  vAlpha =
    (0.32 + 0.68 * inner) *
    uOpacity *
    (0.72 + 0.28 * sin(uTime * 1.1 + aPhase));
  vSeed = aSeed;
}
