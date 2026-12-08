varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vPart;
varying float vStretch;
varying float vAngle;
varying float vSpark;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float c = cos(vAngle);
  float s = sin(vAngle);
  vec2 rotated = vec2(
    p.x * c + p.y * s,
    -p.x * s + p.y * c
  );
  vec2 q = vec2(rotated.x / max(vStretch, 1.0), rotated.y);

  float shape = particleTextureAlpha(q);
  float core = shape * shape;
  float alpha = shape * vAlpha;

  if (alpha < 0.002) {
    discard;
  }

  // 花瓣表面有很淡的丝绒层次，边缘略亮。
  vec3 color = vColor * (0.72 + core * 0.42);
  color += vColor * (1.0 - shape) * 0.12;

  gl_FragColor = vec4(color, alpha);
}
