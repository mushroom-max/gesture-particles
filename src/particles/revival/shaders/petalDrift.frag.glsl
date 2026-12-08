varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vSpecies;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float width = 1.0;

  if (vSpecies > 1.5) {
    width = 0.62;
  }

  if (vSpecies > 2.5) {
    width = 0.5;
  }

  float n = valueNoise(p * 3.2 + vec2(vSeed * 17.0, vSeed * 9.0));
  float r = length(vec2(p.x / width, p.y)) + (n - 0.5) * 0.08;
  float shape = 1.0 - smoothstep(0.3, 1.0, r);

  // 樱花花瓣顶端的缺口。
  if (vSpecies > 0.5 && vSpecies < 1.5) {
    float notch = smoothstep(0.0, 0.32, abs(p.x) + max(0.0, 0.55 - p.y) * 1.8);
    shape *= notch;
  }

  // 百合/彼岸花：拉长并收尖。
  if (vSpecies > 1.5) {
    shape *= smoothstep(0.05, 0.4, 1.0 - abs(p.y) * 0.65);
  }

  // 牡丹：边缘的细碎褶皱。
  if (vSpecies > 3.5) {
    shape *= 0.86 + 0.14 * sin(p.x * 18.0 + p.y * 12.0 + vSeed * 20.0);
  }

  if (shape < 0.01) {
    discard;
  }

  float vein =
    (1.0 - smoothstep(0.02, 0.1, abs(p.x))) *
    smoothstep(0.0, 0.5, 0.7 - abs(p.y));

  vec3 color = vColor * (0.82 + vein * 0.35);
  color += vec3(1.0, 0.97, 0.92) * vein * 0.16;

  gl_FragColor = vec4(color, shape * vAlpha);
}
