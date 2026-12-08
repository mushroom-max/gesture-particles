varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
varying float vSpark;
varying float vStretch;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  vec2 q = vec2(p.x / max(vStretch, 1.0), p.y);
  float shape = particleTextureAlpha(q);
  float core = shape * shape;

  float spark = 0.0;

  if (vSpark > 0.01) {
    float crossA =
      (1.0 - smoothstep(0.0, 0.075, abs(q.y))) *
      (1.0 - smoothstep(0.12, 1.0, abs(q.x)));
    float crossB =
      (1.0 - smoothstep(0.0, 0.075, abs(q.x))) *
      (1.0 - smoothstep(0.12, 1.0, abs(q.y)));
    spark = (crossA + crossB) * vSpark;
  }

  float alpha = shape * vAlpha + spark * vAlpha * 0.9;

  if (alpha < 0.002) {
    discard;
  }

  vec3 color = vColor * (0.75 + core * 0.8);
  color += vec3(1.0, 0.98, 0.92) * spark * 0.45;

  gl_FragColor = vec4(color, alpha);
}
