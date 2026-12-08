varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float shape = particleTextureAlpha(p);
  float core = shape * shape;
  float alpha = shape * vAlpha;

  if (alpha < 0.002) {
    discard;
  }

  gl_FragColor = vec4(vColor * (0.7 + core * 0.75), alpha);
}
