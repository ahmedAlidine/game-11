import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRAPHICS_QUALITY_PRESETS,
  detectOptimalGraphicsSettings,
  isValidGraphicsQuality,
  resolveGraphicsQualityPreset,
} from './graphicsQuality';

test('defines all 4 required graphics quality options with exact Arabic labels', () => {
  assert.equal(GRAPHICS_QUALITY_PRESETS.length, 4);
  assert.deepEqual(
    GRAPHICS_QUALITY_PRESETS.map((p) => p.label),
    [
      '720p (أداء سلس)',
      '1080p (متوازن)',
      'FHD (عالي الدقة)',
      'ألترا (Ultra - أقصى وضوح)',
    ]
  );
});

test('computes exact pixel ratios, disables shadows on all presets, and exposes exposure', () => {
  const low = resolveGraphicsQualityPreset('low');
  assert.equal(low.computePixelRatio(3), 0.75);
  assert.equal(low.shadowEnabled, false);
  assert.equal(low.shadowMapSize, 0);
  assert.equal(low.antialias, false);

  const med = resolveGraphicsQualityPreset('medium');
  assert.equal(med.computePixelRatio(3), 1.0);
  assert.equal(med.shadowEnabled, false);
  assert.equal(med.shadowMapSize, 0);

  const high = resolveGraphicsQualityPreset('high');
  assert.equal(high.computePixelRatio(3), 1.5);
  assert.equal(high.computePixelRatio(1), 1.0);
  assert.equal(high.shadowEnabled, false);
  assert.equal(high.shadowMapSize, 0);

  const ultra = resolveGraphicsQualityPreset('ultra');
  assert.equal(ultra.computePixelRatio(2.5), 2.0);
  assert.equal(ultra.computePixelRatio(1.5), 1.5);
  assert.equal(ultra.shadowEnabled, false);
  assert.equal(ultra.shadowMapSize, 0);
  assert.equal(ultra.shadowAutoUpdate, false);
  assert.equal(ultra.toneMappingExposure, 1.05);

  assert.equal(isValidGraphicsQuality('ultra'), true);
  assert.equal(isValidGraphicsQuality('invalid'), false);
});

test('detectOptimalGraphicsSettings picks best profile for each device tier', () => {
  // Low-end phone (2GB RAM / weak GPU)
  const budgetPhone = detectOptimalGraphicsSettings({
    isMobileTouch: true,
    deviceMemory: 2,
    hardwareConcurrency: 4,
    gpuRenderer: 'Mali-G52 MC2',
  });
  assert.equal(budgetPhone.quality, 'low');
  assert.equal(budgetPhone.fpsLimit, 30);
  assert.equal(budgetPhone.shadowQuality, 'off');

  // Redmi Note 11 Pro+ 5G (8GB RAM, 8 cores, Mali-G68 MC4)
  const redmi = detectOptimalGraphicsSettings({
    isMobileTouch: true,
    deviceMemory: 8,
    hardwareConcurrency: 8,
    gpuRenderer: 'Mali-G68 MC4',
  });
  assert.equal(redmi.quality, 'medium');
  assert.equal(redmi.fpsLimit, 60);
  assert.equal(redmi.postProcessing, 'low');
  assert.equal(redmi.shadowQuality, 'off');

  // Flagship phone (Snapdragon 8 Gen 3 / Adreno 750)
  const flagship = detectOptimalGraphicsSettings({
    isMobileTouch: true,
    deviceMemory: 12,
    hardwareConcurrency: 8,
    gpuRenderer: 'Adreno (TM) 750',
  });
  assert.equal(flagship.quality, 'high');
  assert.equal(flagship.postProcessing, 'medium');
  assert.equal(flagship.shadowQuality, 'off');

  // Desktop software WebGL
  const swDesktop = detectOptimalGraphicsSettings({
    isMobileTouch: false,
    deviceMemory: 8,
    hardwareConcurrency: 8,
    gpuRenderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))',
  });
  assert.equal(swDesktop.quality, 'low');
  assert.equal(swDesktop.shadowQuality, 'off');

  // High-end gaming desktop
  const gamingPc = detectOptimalGraphicsSettings({
    isMobileTouch: false,
    deviceMemory: 16,
    hardwareConcurrency: 12,
    gpuRenderer: 'NVIDIA GeForce RTX 4070',
  });
  assert.equal(gamingPc.quality, 'ultra');
  assert.equal(gamingPc.fpsLimit, 90);
  assert.equal(gamingPc.postProcessing, 'high');
  assert.equal(gamingPc.shadowQuality, 'off');
});
