import * as THREE from 'three';
import { WeaponId } from '../types/controls';
import {
  AutoCalibratedWeaponResult,
  LoadExternalWeaponOptions,
  STANDARD_WEAPON_LENGTH_M,
  WEAPON_AUTO_CALIBRATION_DEFAULTS,
  WeaponAutoCalibrationOptions,
  attachAutoCalibratedWeaponToRightHand,
  autoCalibrateWeaponModel,
  findSoldierRightHandBone,
  loadAndAutoCalibrateWeapon,
} from './weaponAutoCalibration';

export {
  STANDARD_WEAPON_LENGTH_M,
  WEAPON_AUTO_CALIBRATION_DEFAULTS,
  attachAutoCalibratedWeaponToRightHand,
  autoCalibrateWeaponModel,
  findSoldierRightHandBone,
  loadAndAutoCalibrateWeapon,
};
export type {
  AutoCalibratedWeaponResult,
  LoadExternalWeaponOptions,
  WeaponAutoCalibrationOptions,
};

export interface PackWeaponArticulatedParts {
  rpgWarheadGroup: THREE.Group | null;
  magGroup: THREE.Group | null;
}

export interface NormalizedWeaponTemplate {
  lengthM: number;
  muzzlePos: THREE.Vector3;
  ejectionPos: THREE.Vector3;
  topRailY: number;
  topRailZ: number;
  rightGripPos: THREE.Vector3;
  leftGripPos: THREE.Vector3;
}

export interface HostedWeaponInstance {
  container: THREE.Group;
  template: NormalizedWeaponTemplate;
  parts: PackWeaponArticulatedParts;
}

export const EXCLUDED_HOSTED_PACK_NODE_NAMES: readonly string[] = [
  'ThirdPersonBaseballBat',
  'ThirdPersonFireAxe',
  'ThirdPersonHammer_01',
  'ThirdPersonKatana_01',
  'ThirdPersonKnife_01',
  'ThirdPersonKnife_02',
  'ThirdPersonKnife_03',
  'ThirdPersonPan',
  'ThirdPersonPickAxe',
  'ThirdPersonPoliceBaton_02',
  'ThirdPersonShovel',
  'ThirdPersonDesertEagle',
  'ThirdPersonG18',
  'ThirdPersonM1917',
  'ThirdPersonM9',
  'ThirdPersonMiniUzi',
];

/**
 * Legacy external weapon GLBs have been permanently removed.
 * All soldier weapons are now built purely procedurally via
 * `proceduralArsenal.ts`, `ak47Rifle.ts`, and `m4a1Carbine.ts`.
 */
export const HOSTED_WEAPON_PACK_NODE_MAP: Partial<Record<WeaponId, string>> = {};

export function instantiateHostedWeapon(
  _weaponId: WeaponId
): HostedWeaponInstance | null {
  return null;
}

export function hasHostedWeaponLoaded(_weaponId: WeaponId): boolean {
  return false;
}

export function subscribeHostedWeaponsReady(_cb: () => void): () => void {
  return () => {
    // External hosted weapons removed — procedural models are ready immediately.
  };
}

export function getHostedWeaponsLoadState(): {
  packLoaded: boolean;
  rpgLoaded: boolean;
  count: number;
  totalExpected: number;
} {
  return {
    packLoaded: false,
    rpgLoaded: false,
    count: 0,
    totalExpected: 0,
  };
}

export function preloadHostedWeapons(): Promise<void> {
  return Promise.resolve();
}
