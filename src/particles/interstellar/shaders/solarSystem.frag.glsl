varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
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

  float spark = 0.0;

  if (vSpark > 0.01) {
    float crossA =
      (1.0 - smoothstep(0.0, 0.08, abs(q.y))) *
      (1.0 - smoothstep(0.1, 1.0, abs(q.x)));
    float crossB =
      (1.0 - smoothstep(0.0, 0.08, abs(q.x))) *
      (1.0 - smoothstep(0.1, 1.0, abs(q.y)));
    spark = (crossA + crossB) * vSpark * 0.75;
  }

  float alpha = shape * vAlpha + spark * vAlpha * 0.8;

  if (alpha < 0.002) {
    discard;
  }

  vec3 color = vColor * (0.7 + core * 0.55);
  color += vec3(1.0, 0.96, 0.88) * spark * 0.35;

  gl_FragColor = vec4(color, alpha);
}
