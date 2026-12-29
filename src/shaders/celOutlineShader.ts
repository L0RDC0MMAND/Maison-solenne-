import * as THREE from 'three';

export interface CelMaterialOptions {
  color: THREE.ColorRepresentation;
  shadowColor?: THREE.ColorRepresentation;
  highlightColor?: THREE.ColorRepresentation;
  inkColor?: THREE.ColorRepresentation;
  lightDir?: THREE.Vector3;
  bands?: number;
  rimStrength?: number;
  hatching?: boolean;
}

export interface OutlineMaterialOptions {
  color?: THREE.ColorRepresentation;
  thickness?: number;
}

export const DEFAULT_INK_COLOR = '#2b2520';
export const DEFAULT_PAPER_COLOR = '#f5efe4';

const CEL_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPosition.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const CEL_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uShadowColor;
  uniform vec3 uHighlightColor;
  uniform vec3 uInkColor;
  uniform vec3 uLightDir;
  uniform float uBands;
  uniform float uRimStrength;
  uniform float uHatching;

  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  // Lightweight screen-space hash for subtle cotton-paper grain
  float paperHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uLightDir);
    vec3 V = normalize(vViewDir);

    // Wrapped NdotL so shadow transitions stay warm and sculptural
    float ndl = dot(N, L) * 0.5 + 0.5;
    float bands = max(2.0, uBands);
    float stepped = floor(ndl * bands) / (bands - 1.0);
    stepped = clamp(stepped, 0.0, 1.0);

    // Soft anti-aliased transition between cel bands using screen derivatives
    float aa = max(fwidth(ndl) * 1.4, 0.02);
    float bandEdge = smoothstep(0.0, aa, fract(ndl * bands));
    float prevStep = clamp((floor(ndl * bands) - 1.0) / (bands - 1.0), 0.0, 1.0);
    float smoothStepVal = mix(prevStep, stepped, bandEdge);

    // Base cel color blend: shadow -> midtone -> sunlit highlight
    vec3 col;
    if (smoothStepVal < 0.5) {
      col = mix(uShadowColor, uColor, smoothStepVal * 2.0);
    } else {
      col = mix(uColor, uHighlightColor, (smoothStepVal - 0.5) * 2.0);
    }

    // Crisp warm paper rim highlight on silhouette edges facing the light
    float fresnel = 1.0 - max(dot(N, V), 0.0);
    float rimMask = smoothstep(0.68, 0.74, fresnel) * smoothstep(0.15, 0.45, dot(N, L) + 0.25);
    col = mix(col, uHighlightColor, rimMask * uRimStrength);

    // Subtle diagonal ink hatching inside deep shadow bands
    if (uHatching > 0.5 && ndl < 0.36) {
      float diag = gl_FragCoord.x * 0.65 + gl_FragCoord.y * 0.65;
      float line = smoothstep(0.62, 0.78, fract(diag * 0.14));
      float shadowStrength = smoothstep(0.36, 0.16, ndl);
      col = mix(col, uInkColor, line * shadowStrength * 0.18);

      // Cross-hatch only in the deepest core shadow
      if (ndl < 0.2) {
        float diag2 = gl_FragCoord.x * 0.65 - gl_FragCoord.y * 0.65;
        float line2 = smoothstep(0.66, 0.82, fract(diag2 * 0.14));
        col = mix(col, uInkColor, line2 * smoothstep(0.2, 0.05, ndl) * 0.14);
      }
    }

    // Very subtle tactile grain so surfaces sit naturally on cream paper
    float grain = (paperHash(floor(gl_FragCoord.xy)) - 0.5) * 0.024;
    col += grain;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const OUTLINE_VERTEX_SHADER = /* glsl */ `
  uniform float uThickness;

  void main() {
    // World-space normal extrusion pairs cleanly with an orthographic camera
    // so ink line weights remain uniform across depth.
    vec3 displaced = position + normalize(normal) * uThickness;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

const OUTLINE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uOutlineColor;

  void main() {
    gl_FragColor = vec4(uOutlineColor, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createCelMaterial(options: CelMaterialOptions): THREE.ShaderMaterial {
  const baseColor = new THREE.Color(options.color);
  const shadowColor = options.shadowColor
    ? new THREE.Color(options.shadowColor)
    : baseColor.clone().multiply(new THREE.Color('#9c8a79'));
  const highlightColor = options.highlightColor
    ? new THREE.Color(options.highlightColor)
    : baseColor.clone().lerp(new THREE.Color('#fbf7ef'), 0.36);

  return new THREE.ShaderMaterial({
    vertexShader: CEL_VERTEX_SHADER,
    fragmentShader: CEL_FRAGMENT_SHADER,
    uniforms: {
      uColor: { value: baseColor },
      uShadowColor: { value: shadowColor },
      uHighlightColor: { value: highlightColor },
      uInkColor: { value: new THREE.Color(options.inkColor ?? DEFAULT_INK_COLOR) },
      uLightDir: { value: (options.lightDir ?? new THREE.Vector3(6, 10, 5)).clone().normalize() },
      uBands: { value: options.bands ?? 3 },
      uRimStrength: { value: options.rimStrength ?? 0.35 },
      uHatching: { value: options.hatching === false ? 0 : 1 },
    },
  });
}

export function createOutlineMaterial(options: OutlineMaterialOptions = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: OUTLINE_VERTEX_SHADER,
    fragmentShader: OUTLINE_FRAGMENT_SHADER,
    side: THREE.BackSide,
    uniforms: {
      uOutlineColor: { value: new THREE.Color(options.color ?? DEFAULT_INK_COLOR) },
      uThickness: { value: options.thickness ?? 0.032 },
    },
  });
}

/**
 * Clones a geometry and averages vertex normals across shared positions so
 * inverted-hull extrusion produces continuous outlines on hard-edged forms.
 */
export function createSmoothOutlineGeometry(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const cloned = geometry.clone();
  const posAttr = cloned.getAttribute('position');
  const normAttr = cloned.getAttribute('normal');

  if (!posAttr || !normAttr) {
    cloned.computeVertexNormals();
    return cloned;
  }

  const accum = new Map<string, THREE.Vector3>();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    n.fromBufferAttribute(normAttr, i);
    const key = `${Math.round(v.x * 10000)},${Math.round(v.y * 10000)},${Math.round(v.z * 10000)}`;
    const existing = accum.get(key);
    if (existing) {
      existing.add(n);
    } else {
      accum.set(key, n.clone());
    }
  }

  const smoothNormals = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    const key = `${Math.round(v.x * 10000)},${Math.round(v.y * 10000)},${Math.round(v.z * 10000)}`;
    const avg = accum.get(key)!.clone().normalize();
    smoothNormals[i * 3] = avg.x;
    smoothNormals[i * 3 + 1] = avg.y;
    smoothNormals[i * 3 + 2] = avg.z;
  }

  cloned.setAttribute('normal', new THREE.BufferAttribute(smoothNormals, 3));
  return cloned;
}
