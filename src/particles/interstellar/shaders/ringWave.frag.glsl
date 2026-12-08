uniform float uOpacity;

varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float shape = particleTextureAlpha(p);
  float alpha = shape * vAlpha * uOpacity;

  if (alpha < 0.002) {
    discard;
  }

  gl_FragColor = vec4(vColor, alpha);
}
