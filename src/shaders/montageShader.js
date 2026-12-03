import * as THREE from 'three'

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const fragmentShader = /* glsl */ `
precision highp float;

uniform sampler2D uTexture;
uniform float uTime;
uniform int uMode;
uniform float uIntensity;
uniform vec3 uAccentColor;
uniform float uOpacity;
uniform vec2 uResolution;

varying vec2 vUv;

float montageLuma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec4 sampleTex(vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    return vec4(0.0);
  }
  return texture2D(uTexture, uv);
}

/* Mode 0 — fearful: vertical slice shear + RGB chromatic aberration + micro jitter */
vec4 modeFearful(vec2 uv, float intensity) {
  float t = uTime;
  float slices = 14.0;
  float band = floor(uv.x * slices);
  float shear = sin(band * 1.7 + t * 6.0) * 0.012 * intensity;
  float jitter = (sin(t * 38.0 + uv.y * 40.0) * 0.0018
    + cos(t * 52.0 + uv.x * 30.0) * 0.0012) * intensity;

  vec2 base = uv + vec2(shear + jitter, jitter * 0.6);
  float ca = 0.0045 * intensity;
  float r = sampleTex(base + vec2(ca, 0.0)).r;
  float g = sampleTex(base).g;
  float b = sampleTex(base - vec2(ca, 0.0)).b;
  float a = sampleTex(base).a;
  vec3 col = vec3(r, g, b);
  col = mix(col, col * (0.92 + 0.08 * uAccentColor), 0.12 * intensity);
  return vec4(col, a);
}

/* Mode 1 — irritated: center magnification + Sobel edges */
vec4 modeIrritated(vec2 uv, float intensity) {
  vec2 c = uv - 0.5;
  float mag = 1.0 + 0.55 * intensity;
  vec2 zoomed = c / mag + 0.5;
  // slight radial press
  zoomed = 0.5 + (zoomed - 0.5) * (1.0 - length(c) * 0.15 * intensity);

  vec4 base = sampleTex(zoomed);
  vec2 px = 1.0 / max(uResolution, vec2(1.0));

  float tl = montageLuma(sampleTex(zoomed + vec2(-px.x,  px.y)).rgb);
  float t  = montageLuma(sampleTex(zoomed + vec2( 0.0,  px.y)).rgb);
  float tr = montageLuma(sampleTex(zoomed + vec2( px.x,  px.y)).rgb);
  float l  = montageLuma(sampleTex(zoomed + vec2(-px.x,  0.0)).rgb);
  float r  = montageLuma(sampleTex(zoomed + vec2( px.x,  0.0)).rgb);
  float bl = montageLuma(sampleTex(zoomed + vec2(-px.x, -px.y)).rgb);
  float b  = montageLuma(sampleTex(zoomed + vec2( 0.0, -px.y)).rgb);
  float br = montageLuma(sampleTex(zoomed + vec2( px.x, -px.y)).rgb);

  float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br;
  float gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
  float edge = clamp(length(vec2(gx, gy)) * (1.6 + intensity), 0.0, 1.0);

  vec3 col = base.rgb;
  col = mix(col, col * col * 1.15, 0.25 * intensity);
  col = mix(col, vec3(0.05), edge * 0.55 * intensity);
  col = mix(col, uAccentColor, edge * 0.2 * intensity);
  return vec4(col, base.a);
}

/* Mode 2 — nostalgic: diagonal triple echo + slit-scan stretch */
vec4 modeNostalgic(vec2 uv, float intensity) {
  vec2 dir = normalize(vec2(0.75, 0.65));
  float amt = 0.028 * intensity;
  vec4 a = sampleTex(uv);
  vec4 b = sampleTex(uv - dir * amt);
  vec4 c = sampleTex(uv - dir * amt * 2.1);

  // Slit-scan stretch along a diagonal band
  float slit = smoothstep(0.35, 0.42, uv.x + uv.y * 0.35)
    - smoothstep(0.58, 0.68, uv.x + uv.y * 0.35);
  float stretch = slit * 0.08 * intensity;
  vec2 stretched = uv + vec2(stretch * sin(uTime * 0.7), -stretch * 0.5);
  vec4 s = sampleTex(stretched);

  vec4 echo = a * 0.5 + b * 0.3 + c * 0.2;
  vec4 col = mix(echo, s, slit * 0.65);
  col.rgb = mix(col.rgb, col.rgb * vec3(0.95, 0.97, 1.05), 0.2 * intensity);
  return col;
}

/* Mode 3 — structured: grid crop + pixelate + frame overlay */
vec4 modeStructured(vec2 uv, float intensity) {
  float cells = mix(18.0, 10.0, clamp(intensity, 0.0, 1.5) / 1.5);
  vec2 gridUv = floor(uv * cells) / cells + 0.5 / cells;
  float pixelMix = 0.55 * intensity;
  vec2 sampleUv = mix(uv, gridUv, pixelMix);

  // Geometric crop bands
  float gx = abs(fract(uv.x * 6.0) - 0.5);
  float gy = abs(fract(uv.y * 6.0) - 0.5);
  float crop = step(0.42, gx) * step(0.42, gy);
  sampleUv = mix(sampleUv, gridUv, crop * 0.35 * intensity);

  vec4 tex = sampleTex(sampleUv);

  // Thin architectural frame lines
  float lineX = smoothstep(0.008, 0.0, abs(fract(uv.x * 4.0) - 0.5) - 0.48);
  float lineY = smoothstep(0.008, 0.0, abs(fract(uv.y * 4.0) - 0.5) - 0.48);
  float frame = max(lineX, lineY) * intensity;

  vec3 col = tex.rgb;
  col = mix(col, vec3(montageLuma(col)), 0.15 * intensity);
  col = mix(col, vec3(0.07), frame * 0.55);
  return vec4(col, tex.a);
}

/* Mode 4 — dreamy: halftone dots + slow sine refraction */
vec4 modeDreamy(vec2 uv, float intensity) {
  float wave = sin(uv.y * 10.0 + uTime * 0.7) * 0.012 * intensity
    + cos(uv.x * 8.0 - uTime * 0.45) * 0.01 * intensity;
  vec2 warped = uv + vec2(wave, wave * 0.7);
  vec4 tex = sampleTex(warped);

  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 ht = warped * vec2(aspect, 1.0) * mix(48.0, 72.0, intensity * 0.35);
  vec2 cell = fract(ht) - 0.5;
  float lum = montageLuma(tex.rgb);
  float radius = mix(0.42, 0.12, clamp(lum, 0.0, 1.0));
  float dotMask = smoothstep(radius, radius - 0.08, length(cell));

  vec3 tone = mix(vec3(0.96), uAccentColor * 0.35 + vec3(0.15), 0.25);
  vec3 col = mix(tone, tex.rgb, 0.55 + 0.25 * (1.0 - intensity * 0.3));
  col = mix(col, tex.rgb * 0.2 + tone * 0.1, dotMask * 0.55 * intensity);
  return vec4(col, tex.a);
}

void main() {
  vec4 color;
  float intensity = clamp(uIntensity, 0.0, 1.6);

  if (uMode == 0) {
    color = modeFearful(vUv, intensity);
  } else if (uMode == 1) {
    color = modeIrritated(vUv, intensity);
  } else if (uMode == 2) {
    color = modeNostalgic(vUv, intensity);
  } else if (uMode == 3) {
    color = modeStructured(vUv, intensity);
  } else {
    color = modeDreamy(vUv, intensity);
  }

  if (color.a < 0.05) discard;

  color.a *= uOpacity;
  if (color.a < 0.02) discard;

  gl_FragColor = color;
}
`

/**
 * Create a ShaderMaterial for cutout montage layers.
 * Modes 0–4 map to neuroRules.shaderMode.
 */
export function createMontageMaterial({
  texture,
  mode = 0,
  intensity = 1.0,
  accentColor = '#111111',
  opacity = 1.0,
} = {}) {
  const map = texture || null
  const res = new THREE.Vector2(
    map?.image?.width || 512,
    map?.image?.height || 512,
  )

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTexture: { value: map },
      uTime: { value: 0 },
      uMode: { value: mode },
      uIntensity: { value: intensity },
      uAccentColor: { value: new THREE.Color(accentColor) },
      uOpacity: { value: opacity },
      uResolution: { value: res },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })

  return material
}

export function updateMontageTime(material, time) {
  if (material?.uniforms?.uTime) material.uniforms.uTime.value = time
}

export function setMontageIntensity(material, value) {
  if (material?.uniforms?.uIntensity) material.uniforms.uIntensity.value = value
}

export function setMontageOpacity(material, value) {
  if (material?.uniforms?.uOpacity) material.uniforms.uOpacity.value = value
}
