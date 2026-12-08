uniform float uTime;
uniform float uOpacity;
uniform vec3 uWarm;
uniform vec3 uCool;
uniform vec3 uViolet;

varying vec2 vUv;
varying vec3 vColor;
varying float vSeed;
varying float vPhase;
varying float vSpeed;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float n1 = valueNoise(p * 2.4 + vec2(vSeed * 19.0, vSeed * 7.0));
  float n2 = valueNoise(p * 2.3 + vec2(vSeed * 13.0 + 4.7, vSeed * 5.0));
  vec2 q = p + (vec2(n1, n2) - 0.5) * 0.06;

  float r = length(q);
  float twinkle = 0.82 + 0.18 * sin(uTime * vSpeed + vPhase);
  float soft = pow(max(0.0, 1.0 - r), 2.7);

  float warmEdge = pow(max(0.0, 1.0 - length(q + vec2(0.014, 0.0))), 3.2);
  float coolEdge = pow(max(0.0, 1.0 - length(q - vec2(0.012, 0.004))), 3.0);
  float violetEdge = pow(max(0.0, 1.0 - length(q + vec2(0.002, -0.014))), 3.0);

  vec3 chroma = uWarm * warmEdge + uCool * coolEdge + uViolet * violetEdge;
  vec3 color = mix(vColor, chroma, 0.28);

  float alpha = soft * uOpacity * twinkle;

  if (alpha < 0.001) {
    discard;
  }

  gl_FragColor = vec4(color * (0.7 + soft * 0.4), alpha);
}
