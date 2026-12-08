uniform vec3 uHotA;
uniform vec3 uHotB;
uniform vec3 uCoolA;
uniform vec3 uCoolB;
uniform float uOpacity;

varying float vLife;
varying float vSeed;
varying float vTint;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float shape = particleTextureAlpha(p);
  float life = clamp(vLife, 0.0, 1.0);
  float alpha = shape * pow(life, 1.4) * uOpacity;

  if (alpha < 0.002) {
    discard;
  }

  vec3 hot = mix(uHotA, uHotB, vTint);
  vec3 cool = mix(uCoolA, uCoolB, vTint);
  vec3 color = mix(cool, hot, smoothstep(0.0, 1.0, life));

  gl_FragColor = vec4(color * (0.55 + life * 0.45), alpha);
}
