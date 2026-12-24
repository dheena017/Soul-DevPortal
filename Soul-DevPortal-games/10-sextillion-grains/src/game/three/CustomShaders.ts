import * as THREE from 'three';

/**
 * Luminous blue atmospheric rim glow for Stage 7 Earth.
 */
export function createAtmosphereFresnelMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#38c6ff') },
      uIntensity: { value: 1.35 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(1.0 - max(dot(vNormalWorld, vViewDir), 0.0), 2.8);
        gl_FragColor = vec4(uColor * uIntensity, fresnel * 0.85);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

/**
 * Flowing vertical beam of glowing rice energy for Stage 7 Space Elevator.
 */
export function createSpaceElevatorBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color('#fff5d6') },
      uColorB: { value: new THREE.Color('#00e5ff') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      void main() {
        vUv = uv;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      varying vec3 vNormalView;
      void main() {
        float core = pow(abs(vNormalView.z), 0.75);
        float stream1 = sin(vUv.y * 42.0 - uTime * 7.5 + sin(vUv.x * 18.0) * 1.6) * 0.5 + 0.5;
        float stream2 = sin(vUv.y * 22.0 - uTime * 4.8 - vUv.x * 12.0) * 0.5 + 0.5;
        float grains = pow(stream1, 3.0) * 0.7 + stream2 * 0.3;
        vec3 col = mix(uColorB, uColorA, smoothstep(0.2, 0.9, grains + core * 0.35));
        float alpha = (0.35 + grains * 0.55) * (0.45 + core * 0.65);
        gl_FragColor = vec4(col * 1.25, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Stylized animated turquoise ocean water with shimmering wave crests (Stage 5 Megaport).
 */
export function createOceanWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color('#0c4f78') },
      uShallow: { value: new THREE.Color('#1ea4c4') },
      uFoam: { value: new THREE.Color('#d9f8ff') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w = sin(p.x * 0.85 + uTime * 1.6) * 0.08 + cos(p.z * 1.1 + uTime * 1.25) * 0.06;
        p.y += w;
        vWave = w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uFoam;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        float shimmer = sin(vUv.x * 38.0 + uTime * 2.2) * cos(vUv.y * 28.0 - uTime * 1.7);
        float crest = smoothstep(0.055, 0.13, vWave + shimmer * 0.035);
        vec3 col = mix(uDeep, uShallow, smoothstep(-0.1, 0.12, vWave) * 0.8 + 0.15);
        col = mix(col, uFoam, crest * 0.65);
        gl_FragColor = vec4(col, 0.94);
      }
    `,
    transparent: true,
  });
}

/**
 * Expanding cyan shockwave ring for Stage Clear zoom-out transition.
 */
export function createShockwaveMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color('#00e5ff') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float dist = length(vUv - 0.5) * 2.0;
        float radius = mix(0.08, 0.95, uProgress);
        float ring = smoothstep(0.16, 0.0, abs(dist - radius));
        float fade = 1.0 - smoothstep(0.35, 1.0, uProgress);
        gl_FragColor = vec4(uColor * 1.6, ring * fade * 0.95);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Glowing additive arc beam trail connecting Source Pile to Target Pile during drags.
 */
export function createFlowRibbonMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color('#fff9e6') },
      uColorB: { value: new THREE.Color('#ffd700') },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float edgeFade = sin(vUv.x * 3.14159265);
        float pulse = sin(vUv.x * 24.0 - uTime * 14.0) * 0.5 + 0.5;
        float widthMask = 1.0 - abs(vUv.y - 0.5) * 2.0;
        float core = pow(max(0.0, widthMask), 1.6);
        vec3 col = mix(uColorB, uColorA, pulse * 0.6 + core * 0.4);
        float alpha = edgeFade * core * (0.45 + pulse * 0.55) * uOpacity;
        gl_FragColor = vec4(col * 1.3, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
