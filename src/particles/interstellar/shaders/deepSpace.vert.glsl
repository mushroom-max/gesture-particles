attribute vec3 aPosition;
attribute vec3 aColor;
attribute float aSize;
attribute float aPhase;
attribute float aSpeed;
attribute float aDrift;
attribute float aOpacity;
attribute float aSeed;

uniform float uTime;
uniform float uWarp;
uniform vec2 uWarpDir;
uniform vec3 uFocus;
uniform float uTunnel;
uniform float uGather;
uniform vec3 uCyanHot;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

void main() {
  vec3 p = aPosition;
  float t = uTime * aSpeed + aPhase;

  p.x += sin(t) * aDrift;
  p.y += cos(t * 0.73 + aPhase) * aDrift * 0.6;
  p.z += sin(t * 0.51 + aPhase) * aDrift * (1.0 + uTunnel * 2.0);
  p.z *= 1.0 + uTunnel * 0.85;

  float dist = length(p.xy - uFocus.xy);

  // 握拳时，掌心附近的星尘被引力拉着绕流收拢，但不会塌成一个黑色圆洞。
  float localGather =
    uGather * (1.0 - smoothstep(0.3, 3.0, dist));
  if (localGather > 0.001) {
    float gAngle = localGather * 1.3;
    vec2 relative = p.xy - uFocus.xy;
    float cg = cos(gAngle);
    float sg = sin(gAngle);
    relative = vec2(
      relative.x * cg - relative.y * sg,
      relative.x * sg + relative.y * cg
    );
    p.xy = uFocus.xy + relative * (1.0 - localGather * 0.35);
  }

  float localWarp =
    uWarp * (1.0 - smoothstep(0.25, 2.5, dist));

  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);

  float stretch = 1.0 + localWarp * 9.0;
  float width = 1.0 / sqrt(stretch);
  float angle = atan(uWarpDir.y, uWarpDir.x);
  float c = cos(angle);
  float s = sin(angle);
  vec2 corner = position.xy * aSize;
  vec2 rotated = vec2(
    corner.x * c - corner.y * s,
    corner.x * s + corner.y * c
  );
  mvPosition.xy += rotated * vec2(stretch, width);

  gl_Position = projectionMatrix * mvPosition;

  vUv = position.xy + 0.5;
  vColor = mix(aColor, uCyanHot, localWarp * 0.85);
  vColor *= 0.85 + localWarp * 1.5;
  vAlpha = aOpacity * (0.75 + localWarp * 0.45);
  vSeed = aSeed;
}
