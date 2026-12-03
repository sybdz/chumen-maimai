import * as THREE from 'three';

/**
 * Shared uniform time reference updated once per frame by WormManager.
 * Injects GPU-accelerated wriggling, peristaltic stretching, inchworm arch,
 * and bomber swelling directly into any MeshStandardMaterial via onBeforeCompile.
 *
 * Expects per-instance BufferAttribute `aWormParams` (vec4):
 *   x = random phase offset (0..2PI)
 *   y = wiggle speed (rad/s)
 *   z = wiggle amplitude & liveliness (0.6..1.8)
 *   w = inflation / danger pulse (0..1, used by Bomber before exploding or enraged Caffeine)
 */
export interface WormShaderUniforms {
  uTime: { value: number };
}

export function patchWormMaterial(
  baseMat: THREE.Material,
  sharedUniforms: WormShaderUniforms,
  options: {
    lengthScale: number;
    emissivePulseColor?: THREE.Color;
  }
): THREE.Material {
  const mat = baseMat.clone();
  if (!(mat instanceof THREE.MeshStandardMaterial)) {
    return mat;
  }

  const invLen = 1.0 / Math.max(0.25, options.lengthScale);
  const pulseColor = options.emissivePulseColor ?? new THREE.Color(0x66ff33);

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWormTime = sharedUniforms.uTime;
    shader.uniforms.uWormInvLen = { value: invLen };
    shader.uniforms.uPulseColor = { value: pulseColor };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 aWormParams;
        uniform float uWormTime;
        uniform float uWormInvLen;
        varying float vWormPulse;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float wPhase = aWormParams.x;
        float wSpeed = aWormParams.y;
        float wAmp   = aWormParams.z;
        float wPulse = aWormParams.w;
        vWormPulse   = wPulse;

        // Normalized position along worm body (-0.5 tail to +0.5 head)
        float nz = transformed.z * uWormInvLen;
        float waveArg = uWormTime * wSpeed + wPhase + nz * 7.2;
        float peristArg = uWormTime * wSpeed * 1.35 + wPhase + nz * 9.0;

        // 1. Lateral sinusoidal S-wave wriggling (stronger at head & tail ends)
        float endWeight = 0.35 + 0.85 * abs(nz);
        transformed.x += sin(waveArg) * 0.085 * wAmp / uWormInvLen * endWeight * 0.55;

        // 2. Inchworm vertical hump & peristaltic stretch along Z
        float archWave = max(0.0, sin(waveArg * 0.85));
        float liftMask = clamp(1.0 - abs(nz) * 1.4, 0.0, 1.0);
        transformed.y += archWave * 0.045 * wAmp / uWormInvLen * liftMask;
        transformed.z += sin(peristArg) * 0.032 * wAmp / uWormInvLen;

        // 3. Organic radial bulge traveling down segments
        float bulge = 1.0 + 0.095 * cos(peristArg) * min(wAmp, 1.5);
        // 4. Critical inflation pulsing (e.g. Bomber about to detonate!)
        float swell = 1.0 + wPulse * (0.48 + 0.14 * sin(uWormTime * 28.0 + wPhase));
        transformed.x *= bulge * swell;
        transformed.y *= bulge * swell;
        transformed.z *= (1.0 + wPulse * 0.25);
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uPulseColor;
        varying float vWormPulse;
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (vWormPulse > 0.01) {
          totalEmissiveRadiance += uPulseColor * (vWormPulse * 1.9);
        }
        `
      );
  };

  // Ensure unique shader cache key per lengthScale / pulseColor
  mat.customProgramCacheKey = () =>
    `worm_wriggle_${invLen.toFixed(2)}_${pulseColor.getHexString()}`;

  return mat;
}
