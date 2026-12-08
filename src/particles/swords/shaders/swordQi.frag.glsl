uniform vec3 uCyan;
uniform vec3 uSilver;
uniform vec3 uGold;
uniform float uOpacity;

varying vec2 vUv;
varying float vLife;
varying float vSeed;
varying float vTint;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float n = valueNoise(p * 3.4 + vec2(vSeed * 29.0, vSeed * 11.0));
  float across = abs(p.y) + (n - 0.5) * 0.08;
  float line = 1.0 - smoothstep(0.12, 0.9, across);
  float head = smoothstep(0.0, 1.0, vUv.x);
  float life = clamp(vLife, 0.0, 1.0);
  float alpha = line * head * pow(life, 1.65) * uOpacity;

  if (alpha < 0.002) {
    discard;
  }

  vec3 color = mix(uCyan, uSilver, vTint * smoothstep(0.0, 1.0, life));
  color = mix(color, uGold, smoothstep(0.55, 1.0, vTint) * 0.38);
  color = mix(color, vec3(1.0), smoothstep(0.72, 1.0, life) * vTint * 0.45);

  gl_FragColor = vec4(color, alpha);
}
