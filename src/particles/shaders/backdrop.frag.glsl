uniform float uTime;
uniform float uAspect;
uniform float uPattern;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uAccent;
uniform float uIntensity;
uniform float uOpacity;
uniform vec2 uParallax;
uniform vec2 uFocusUv;
uniform vec3 uFocus;

varying vec2 vUv;

float hash12(vec2 p) {
  p = fract(p * vec2(443.897, 441.423));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}

float valueNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.52;
  mat2 rotation = mat2(0.8, -0.6, 0.6, 0.8);

  for (int i = 0; i < 3; i += 1) {
    value += valueNoise2(p) * amplitude;
    p = rotation * p * 2.03 + vec2(11.7, 5.3);
    amplitude *= 0.48;
  }

  return value;
}

float inkPattern(vec2 uv, out vec3 color) {
  vec2 p = (uv - 0.5) * vec2(uAspect, 1.0) * 2.4;
  p += uParallax * 0.16;
  p += vec2(uTime * 0.006, uTime * -0.004);

  float broad = fbm(p * 1.15);
  float detail = fbm(p * 2.8 + vec2(3.7, -1.4));
  float silk = pow(
    abs(sin(p.y * 2.4 + broad * 5.0 + uTime * 0.035)),
    7.0
  );
  float vein = smoothstep(0.48, 0.76, detail) * (0.35 + silk * 0.9);
  float cloud = smoothstep(0.42, 0.82, broad);

  vec2 focusDelta = (uv - uFocusUv) * vec2(uAspect, 1.0);
  float focusGlow = exp(-dot(focusDelta, focusDelta) * 7.0);

  color = mix(uColorA, uColorB, cloud);
  color += uAccent * (vein * 0.42 + focusGlow * 0.1);
  color += uAccent * pow(1.0 - smoothstep(0.2, 1.0, length(p)), 3.0) * 0.08;

  return cloud * 0.2 + vein * 0.34 + focusGlow * 0.08;
}

float gardenPattern(vec2 uv, out vec3 color) {
  vec2 p = (uv - 0.5) * vec2(uAspect, 1.0) * 2.1;
  p += uParallax * 0.12;
  p += vec2(uTime * 0.004, uTime * -0.003);

  float broad = fbm(p * 1.4 + vec2(7.1, 2.4));
  float bloom = fbm(p * 3.1 - vec2(2.2, 4.8));
  float petals = smoothstep(0.5, 0.82, bloom);
  float wash = smoothstep(0.36, 0.78, broad);

  vec2 focusDelta = (uv - uFocusUv) * vec2(uAspect, 1.0);
  float focusGlow = exp(-dot(focusDelta, focusDelta) * 5.0);

  // 很宽的光柱，像温室里斜落下来的晨光。
  float ray = pow(
    max(0.0, sin((uv.x * 1.4 + uv.y * 0.55 + broad * 0.4) * 6.283 + 1.7)),
    12.0
  );

  color = mix(uColorA, uColorB, wash);
  color += uAccent * (petals * 0.34 + ray * 0.08 + focusGlow * 0.18);
  color += uColorB * smoothstep(0.7, 1.0, uv.y) * 0.06;

  vec2 pollenGrid = uv * vec2(520.0, 330.0);
  vec2 pollenCell = floor(pollenGrid);
  vec2 pollenLocal = fract(pollenGrid) - 0.5;
  float pollen = step(0.9976, hash12(pollenCell + floor(uTime * 0.4))) *
    smoothstep(0.5, 0.0, length(pollenLocal));
  color += uAccent * pollen * 0.34;

  return wash * 0.2 + petals * 0.24 + focusGlow * 0.1 + pollen * 0.08;
}

float cosmosPattern(vec2 uv, out vec3 color) {
  vec2 p = (uv - 0.5) * vec2(uAspect, 1.0) * 2.0;
  p += uParallax * 0.2;
  p += vec2(uTime * 0.002, uTime * -0.0015);

  float broad = fbm(p * 1.05 + vec2(1.8, -3.2));
  float ridge = 1.0 - abs(fbm(p * 2.2 + broad * 1.6) * 2.0 - 1.0);
  ridge = pow(ridge, 3.2);
  float dust = smoothstep(0.55, 0.86, fbm(p * 3.4 - vec2(4.2, 2.0)));

  // 银河带：斜着的亮带 + 细密星点。
  float band = exp(-pow((p.y + p.x * 0.32) * 2.6, 2.0));
  vec2 starUv = uv * vec2(720.0, 450.0);
  vec2 starGrid = floor(starUv);
  vec2 starLocal = fract(starUv) - 0.5;
  float star = step(0.9979, hash12(starGrid + floor(uTime * 0.2))) *
    smoothstep(0.5, 0.0, length(starLocal));
  float twinkle = 0.5 + 0.5 * sin(uTime * 1.7 + hash12(starGrid) * 25.0);

  vec2 focusDelta = (uv - uFocusUv) * vec2(uAspect, 1.0);
  float focusGlow = exp(-dot(focusDelta, focusDelta) * 6.0);

  color = mix(uColorA, uColorB, smoothstep(0.2, 0.9, broad));
  color = mix(color, uAccent, ridge * 0.36);
  color += uAccent * band * 0.14;
  color += vec3(0.72, 0.86, 1.0) * star * twinkle * 0.65;
  color += uAccent * focusGlow * 0.1;
  color *= 1.0 - dust * 0.18;

  return dust * 0.12 + ridge * 0.24 + band * 0.18 + star * 0.15 + focusGlow * 0.04;
}

void main() {
  vec2 uv = vUv;
  vec3 color = vec3(0.0);
  float density;

  if (uPattern < 0.5) {
    density = inkPattern(uv, color);
  } else if (uPattern < 1.5) {
    density = gardenPattern(uv, color);
  } else {
    density = cosmosPattern(uv, color);
  }

  vec2 centered = (uv - 0.5) * vec2(uAspect, 1.0);
  float vignette = 1.0 - smoothstep(0.48, 1.25, length(centered));
  float grain = (hash12(gl_FragCoord.xy + floor(uTime * 30.0)) - 0.5) * 0.018;
  color += grain;

  float alpha = density * uIntensity * uOpacity * mix(0.32, 0.9, vignette);

  if (alpha < 0.002) {
    discard;
  }

  gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.9));
}
