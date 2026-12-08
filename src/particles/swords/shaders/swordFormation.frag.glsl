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
  float spark = 0.0;

  // 剑尖/铭文的十字高光，给高亮粒子一点“金属锋芒”。
  if (vSpark > 0.01) {
    float crossA =
      (1.0 - smoothstep(0.0, 0.09, abs(q.y))) *
      (1.0 - smoothstep(0.1, 0.9, abs(q.x)));
    float crossB =
      (1.0 - smoothstep(0.0, 0.09, abs(q.x))) *
      (1.0 - smoothstep(0.1, 0.9, abs(q.y)));
    spark = (crossA + crossB) * vSpark * 0.7;
  }

  float alpha = (shape * vAlpha + spark * vAlpha * 0.8);

  if (alpha < 0.002) {
    discard;
  }

  vec3 color = vColor * (0.62 + core * 0.55);
  color += vec3(1.0, 0.97, 0.9) * spark * 0.35;

  gl_FragColor = vec4(color, alpha);
}
