varying float vOpacity;
varying float vSeed;
varying vec3 vColor;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float shape = particleTextureAlpha(p);
  float core = shape * shape;
  float alpha = shape * vOpacity;

  if (alpha < 0.002) {
    discard;
  }

  vec3 color = vColor * (0.62 + core * 0.55);
  gl_FragColor = vec4(color, alpha);
}
