uniform vec3 uHot;
uniform vec3 uCool;
uniform float uOpacity;

varying vec2 vUv;
varying float vLife;
varying float vSeed;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float n = valueNoise(p * 3.2 + vec2(vSeed * 23.0, vSeed * 7.0));
  vec2 q = p + (vec2(n, valueNoise(p * 2.4 + vSeed * 31.0)) - 0.5) * 0.18;
  float r = length(q);

  float shape = 1.0 - smoothstep(0.0, 1.0, r);
  float head = smoothstep(0.0, 1.0, vUv.x);
  float life = clamp(vLife, 0.0, 1.0);
  float brightness = pow(life, 1.9);
  float alpha = shape * brightness * uOpacity * (0.42 + 0.58 * head);

  if (alpha < 0.002) {
    discard;
  }

  vec3 color = mix(uCool, uHot, smoothstep(0.0, 1.0, life));
  gl_FragColor = vec4(color * (0.55 + brightness * 0.55 + head * 0.2), alpha);
}
