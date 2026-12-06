import * as THREE from "../../vendor/three/three.module.js";
function createNeonGridMaterial(primaryColor, secondaryColor, fogColor) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScrollZ: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(primaryColor) },
      uSecondaryColor: { value: new THREE.Color(secondaryColor) },
      uFogColor: { value: new THREE.Color(fogColor) },
      uGridScale: { value: 0.22 },
      uPulseSpeed: { value: 1.5 }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uScrollZ;
      uniform vec3 uPrimaryColor;
      uniform vec3 uSecondaryColor;
      uniform vec3 uFogColor;
      uniform float uGridScale;
      uniform float uPulseSpeed;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      float gridLine(vec2 coord, float thickness) {
        vec2 derivative = fwidth(coord);
        vec2 grid = abs(fract(coord - 0.5) - 0.5) / max(derivative, vec2(0.0001));
        float line = min(grid.x, grid.y);
        return 1.0 - smoothstep(0.0, thickness, line);
      }

      void main() {
        // World-space scrolling along Z
        vec2 coord = vec2(vWorldPos.x, vWorldPos.z - uScrollZ) * uGridScale;

        // Major grid lines (toned down for crisp readability against projectiles)
        float major = gridLine(coord, 1.45);
        // Sub-grid lines (2x frequency)
        float minor = gridLine(coord * 2.0, 1.0) * 0.14;

        // Wide central highway lane highlight
        float centerLane = smoothstep(24.0, 6.0, abs(vWorldPos.x));
        vec3 baseLineColor = mix(uPrimaryColor, uSecondaryColor, centerLane * 0.55);

        // Moving synthwave pulse wave along Z
        float pulse = 0.5 + 0.5 * sin((vWorldPos.z - uScrollZ) * 0.08 + uTime * uPulseSpeed);
        float intensity = major * (0.65 + pulse * 0.25) + minor;

        // Dark obsidian deck surface beneath lines
        vec3 deckColor = uFogColor * 0.28;
        vec3 col = deckColor + baseLineColor * intensity * 0.62;

        // Wide side shoulder glow
        float shoulder = smoothstep(22.5, 23.8, abs(vWorldPos.x)) * (1.0 - smoothstep(24.0, 25.5, abs(vWorldPos.x)));
        col += uSecondaryColor * shoulder * 0.34;

        // Distance horizon fade into fog
        float dist = length(vWorldPos.xz - vec2(0.0, 0.0));
        float fogFactor = smoothstep(55.0, 260.0, dist);
        col = mix(col, uFogColor, fogFactor);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}
function createRetroSunMaterial(topColor, midColor, bottomColor) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTopColor: { value: new THREE.Color(topColor) },
      uMidColor: { value: new THREE.Color(midColor) },
      uBottomColor: { value: new THREE.Color(bottomColor) }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uBottomColor;
      varying vec2 vUv;

      void main() {
        vec2 centered = vUv - vec2(0.5);
        float dist = length(centered);
        if (dist > 0.5) discard;

        // Vertical gradient across sun disc
        float y = vUv.y;
        vec3 grad = mix(uBottomColor, uMidColor, smoothstep(0.08, 0.52, y));
        grad = mix(grad, uTopColor, smoothstep(0.48, 0.92, y));

        // Retro scanline slices in the lower 60% of the sun
        float sliceRegion = smoothstep(0.62, 0.12, y);
        float stripeFreq = 26.0;
        float stripe = fract(y * stripeFreq - uTime * 0.25);
        float cutThreshold = mix(0.0, 0.58, sliceRegion);
        if (y < 0.62 && stripe < cutThreshold) {
          discard;
        }

        // Softened retro sun glow so foreground enemies & shots remain crisp
        float edgeGlow = smoothstep(0.5, 0.41, dist);
        vec3 finalCol = grad * (0.48 + (1.0 - edgeGlow) * 0.16);

        gl_FragColor = vec4(finalCol, edgeGlow * 0.82);
      }
    `,
    transparent: true,
    depthWrite: false,
    fog: false
  });
}
export {
  createNeonGridMaterial,
  createRetroSunMaterial
};
