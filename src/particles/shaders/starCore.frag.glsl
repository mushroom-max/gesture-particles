uniform float uTime;
uniform float uIntensity;

varying vec2 vUv;
varying vec3 vColor;
varying float vSeed;
varying float vPhase;
varying float vSpeed;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float n1 = valueNoise(p * 2.7 + vec2(vSeed * 17.0, vSeed * 9.0));
  float n2 = valueNoise(p * 6.1 - vec2(vSeed * 11.0, uTime * 0.03));
  vec2 q = p + (vec2(n1, n2) - 0.5) * 0.05;

  float r = length(q);
  float twinkle =
    0.78 +
    0.16 * sin(uTime * vSpeed + vPhase) +
    0.06 * sin(uTime * vSpeed * 2.31 + vSeed * 21.0);

  float core = exp(-r * r * 90.0);
  float glow = exp(-r * r * 10.0) * 0.16;

  // 用屏幕导数保证星芒至少有约 2px 宽，避免远星只剩单轴。
  float hSpike =
    (1.0 - smoothstep(fwidth(vUv.y) * 0.8, fwidth(vUv.y) * 2.6, abs(q.y))) *
    exp(-abs(q.x) * 4.0);
  float vSpike =
    (1.0 - smoothstep(fwidth(vUv.x) * 0.8, fwidth(vUv.x) * 2.6, abs(q.x))) *
    exp(-abs(q.y) * 4.0);
  float edge = 1.0 - smoothstep(0.68, 1.0, r);

  float shape = (core * 2.0 + glow + (hSpike + vSpike) * 0.62) * edge * twinkle;

  if (shape < 0.002) {
    discard;
  }

  vec3 warm = vec3(1.0, 0.82, 0.56);
  vec3 color = mix(vColor, warm, core * 0.65);
  color *= 0.9 + twinkle * 0.65;

  float alpha = clamp(shape * 0.52, 0.0, 1.0);
  gl_FragColor = vec4(color * uIntensity * (0.55 + shape * 0.85), alpha);
}
