uniform float uOpacity;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float n = valueNoise(p * 2.7 + vec2(vSeed * 19.0, vSeed * 7.0));
  float d = length(p) + (n - 0.5) * 0.18;
  float shape = 1.0 - smoothstep(0.12, 1.0, d);
  float alpha = shape * vAlpha * uOpacity;

  if (alpha < 0.002) {
    discard;
  }

  gl_FragColor = vec4(vColor, alpha);
}
