import { GraphicsQuality, GraphicsSettingsConfig, ShadowQuality } from '../types/controls';

export const GRAPHICS_QUALITY_STORAGE_KEY = 'graphics_quality_level';
export const GRAPHICS_MANUAL_OVERRIDE_STORAGE_KEY = 'graphics_quality_manual_v1';

export interface GraphicsQualityPreset {
  id: GraphicsQuality;
  label: string;
  shortLabel: string;
  shadowEnabled: boolean;
  shadowQuality: ShadowQuality;
  shadowMapSize: number;
  shadowFrustum: number;
  shadowAutoUpdate: boolean;
  toneMappingExposure: number;
  antialias: boolean;
  computePixelRatio: (devicePixelRatio: number) => number;
}

export const GRAPHICS_QUALITY_PRESETS: ReadonlyArray<GraphicsQualityPreset> = [
  {
    id: 'low',
    label: '720p (أداء سلس)',
    shortLabel: '720p',
    shadowEnabled: false,
    shadowQuality: 'off',
    shadowMapSize: 0,
    shadowFrustum: 0,
    shadowAutoUpdate: false,
    toneMappingExposure: 1.0,
    antialias: false,
    computePixelRatio: () => 0.75,
  },
  {
    id: 'medium',
    label: '1080p (متوازن)',
    shortLabel: '1080p',
    shadowEnabled: false,
    shadowQuality: 'off',
    shadowMapSize: 0,
    shadowFrustum: 0,
    shadowAutoUpdate: false,
    toneMappingExposure: 1.0,
    antialias: true,
    computePixelRatio: () => 1.0,
  },
  {
    id: 'high',
    label: 'FHD (عالي الدقة)',
    shortLabel: 'FHD',
    shadowEnabled: false,
    shadowQuality: 'off',
    shadowMapSize: 0,
    shadowFrustum: 0,
    shadowAutoUpdate: false,
    toneMappingExposure: 1.02,
    antialias: true,
    computePixelRatio: (dpr) => Math.min(Math.max(1, dpr || 1), 1.5),
  },
  {
    id: 'ultra',
    label: 'ألترا (Ultra - أقصى وضوح)',
    shortLabel: 'ألترا',
    shadowEnabled: false,
    shadowQuality: 'off',
    shadowMapSize: 0,
    shadowFrustum: 0,
    shadowAutoUpdate: false,
    toneMappingExposure: 1.05,
    antialias: true,
    computePixelRatio: (dpr) => Math.min(Math.max(1, dpr || 1), 2.0),
  },
];

export interface DeviceHardwareProfile {
  isMobileTouch: boolean;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  devicePixelRatio?: number;
  screenWidth?: number;
  screenHeight?: number;
  gpuRenderer?: string;
}

const WEAK_GPU_PATTERN =
  /swiftshader|llvmpipe|software|mesa offscreen|powervr|mali-g5[0-7]|mali-g3[0-9]|mali-t|mali-4|adreno \(tm\) [2-5]|adreno [2-5]\d\d|intel.*hd graphics [2-5]|uhd graphics 600|videocore/i;
const MID_MOBILE_GPU_PATTERN =
  /mali-g6[0-8]|adreno \(tm\) 6[1-4]|adreno 6[1-4]\d/i;
const STRONG_MOBILE_GPU_PATTERN =
  /adreno \(tm\) (6[5-9]|7\d\d|8\d\d)|adreno (6[5-9]\d|7\d\d|8\d\d)|mali-g7\d|mali-g7[12]\d|immortalis|apple gpu/i;
const ULTRA_DESKTOP_GPU_PATTERN =
  /rtx|radeon rx [6-9]|apple m[1-9]|geforce gtx 16|geforce gtx 10[78]|arc a[57]/i;

/**
 * Selects optimal graphics settings automatically based on device CPU cores,
 * RAM, GPU renderer string, and touch/mobile form factor.
 * Keeps shadows disabled so mobile & low-end GPUs stay completely stutter-free.
 */
export function detectOptimalGraphicsSettings(
  profile: DeviceHardwareProfile
): GraphicsSettingsConfig {
  const cores =
    typeof profile.hardwareConcurrency === 'number' && Number.isFinite(profile.hardwareConcurrency)
      ? profile.hardwareConcurrency
      : 4;
  const mem =
    typeof profile.deviceMemory === 'number' && Number.isFinite(profile.deviceMemory)
      ? profile.deviceMemory
      : profile.isMobileTouch
        ? 4
        : 8;
  const gpu = (profile.gpuRenderer || '').trim();
  const isWeakGpu = gpu.length > 0 && WEAK_GPU_PATTERN.test(gpu);

  if (profile.isMobileTouch) {
    // Low-end phones or software WebGL
    if (isWeakGpu || mem <= 3 || cores <= 4) {
      return {
        quality: 'low',
        fpsLimit: mem <= 2 || cores <= 2 ? 30 : 60,
        shadowQuality: 'off',
        viewDistancePct: 50,
        fov: 88,
        postProcessing: 'low',
        vsync: true,
      };
    }

    // Flagship phones (e.g. Snapdragon 8-series, Dimensity Immortalis, recent iPhones)
    const isStrongMobileGpu = STRONG_MOBILE_GPU_PATTERN.test(gpu);
    if (mem >= 8 && cores >= 8 && isStrongMobileGpu) {
      return {
        quality: 'high',
        fpsLimit: 60,
        shadowQuality: 'off',
        viewDistancePct: 75,
        fov: 90,
        postProcessing: 'medium',
        vsync: true,
      };
    }

    // Mid-range mobile (e.g. Redmi Note 11 Pro+ 5G / Mali-G68 / Adreno 61x-64x)
    if (MID_MOBILE_GPU_PATTERN.test(gpu) || mem >= 4) {
      return {
        quality: 'medium',
        fpsLimit: 60,
        shadowQuality: 'off',
        viewDistancePct: 65,
        fov: 90,
        postProcessing: 'low',
        vsync: true,
      };
    }

    return {
      quality: 'low',
      fpsLimit: 60,
      shadowQuality: 'off',
      viewDistancePct: 55,
      fov: 90,
      postProcessing: 'low',
      vsync: true,
    };
  }

  // Desktop / Laptop
  if (isWeakGpu || cores <= 2 || mem <= 3) {
    return {
      quality: 'low',
      fpsLimit: 60,
      shadowQuality: 'off',
      viewDistancePct: 55,
      fov: 90,
      postProcessing: 'low',
      vsync: true,
    };
  }

  if (ULTRA_DESKTOP_GPU_PATTERN.test(gpu) && cores >= 8 && mem >= 8) {
    return {
      quality: 'ultra',
      fpsLimit: 90,
      shadowQuality: 'off',
      viewDistancePct: 95,
      fov: 90,
      postProcessing: 'high',
      vsync: true,
    };
  }

  if (cores >= 6 && mem >= 8) {
    return {
      quality: 'high',
      fpsLimit: 60,
      shadowQuality: 'off',
      viewDistancePct: 85,
      fov: 90,
      postProcessing: 'medium',
      vsync: true,
    };
  }

  return {
    quality: 'medium',
    fpsLimit: 60,
    shadowQuality: 'off',
    viewDistancePct: 70,
    fov: 90,
    postProcessing: 'low',
    vsync: true,
  };
}

let cachedGpuRenderer: string | undefined;

function probeWebglRendererName(): string {
  if (cachedGpuRenderer !== undefined) return cachedGpuRenderer;
  cachedGpuRenderer = '';
  if (typeof document === 'undefined') return cachedGpuRenderer;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return cachedGpuRenderer;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const val = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (typeof val === 'string') cachedGpuRenderer = val;
    }
    if (!cachedGpuRenderer) {
      const fallback = gl.getParameter(gl.RENDERER);
      if (typeof fallback === 'string') cachedGpuRenderer = fallback;
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    // Keep empty string when WebGL probe is unavailable
  }
  return cachedGpuRenderer;
}

export function probeDeviceHardwareProfile(): DeviceHardwareProfile {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { isMobileTouch: false, hardwareConcurrency: 4, deviceMemory: 8 };
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const isTouch =
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
    /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || '');
  return {
    isMobileTouch: isTouch,
    hardwareConcurrency: nav.hardwareConcurrency,
    deviceMemory: nav.deviceMemory,
    devicePixelRatio: window.devicePixelRatio || 1,
    screenWidth: window.screen?.width || window.innerWidth,
    screenHeight: window.screen?.height || window.innerHeight,
    gpuRenderer: probeWebglRendererName(),
  };
}

export function getAutoDeviceGraphicsSettings(): GraphicsSettingsConfig {
  return detectOptimalGraphicsSettings(probeDeviceHardwareProfile());
}

export function hasManualGraphicsOverride(): boolean {
  try {
    return window.localStorage.getItem(GRAPHICS_MANUAL_OVERRIDE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setManualGraphicsOverride(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(GRAPHICS_MANUAL_OVERRIDE_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(GRAPHICS_MANUAL_OVERRIDE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function resolveGraphicsQualityPreset(level: GraphicsQuality): GraphicsQualityPreset {
  return (
    GRAPHICS_QUALITY_PRESETS.find((p) => p.id === level) ??
    GRAPHICS_QUALITY_PRESETS[2]
  );
}

export function isValidGraphicsQuality(value: unknown): value is GraphicsQuality {
  return value === 'low' || value === 'medium' || value === 'high' || value === 'ultra';
}

export function loadSavedGraphicsQuality(): GraphicsQuality | null {
  try {
    const raw = window.localStorage.getItem(GRAPHICS_QUALITY_STORAGE_KEY);
    return isValidGraphicsQuality(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveGraphicsQuality(level: GraphicsQuality): void {
  try {
    window.localStorage.setItem(GRAPHICS_QUALITY_STORAGE_KEY, level);
  } catch {
    // Ignore storage quota errors
  }
}
