varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);

  if (r > 1.0) {
    discard;
  }

  // 柔和的圆盘 + 很细的色散边缘，像失焦光斑。
  float disk = 1.0 - smoothstep(0.1, 1.0, r);
  float ring = smoothstep(0.72, 0.94, r) * (1.0 - smoothstep(0.94, 1.0, r));
  float inner = 1.0 - smoothstep(0.0, 0.62, r);
  float chromatic = smoothstep(0.66, 1.0, r) * 0.5;

  vec3 color = vColor * (0.52 + inner * 0.55);
  color += vec3(0.3, 0.5, 0.7) * chromatic * vSeed;
  color += vColor * ring * 0.5;

  float alpha = (disk * 0.34 + ring * 0.18) * vAlpha;

  if (alpha < 0.001) {
    discard;
  }

  gl_FragColor = vec4(color, alpha);
}
