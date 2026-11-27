import * as THREE from 'three';
import { createSwayMaterial } from '../materials';
import { soften } from '../softShading';

/**
 * Materials for block models. Colour and ambient occlusion are baked into the vertex colours,
 * so one material serves every voxel mesh. The sway variant bends foliage in the wind.
 */
export const voxelMat = soften(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), 0.12);
export const voxelSwayMat = createSwayMaterial();
/** Unlit blocks for glowing things (mushroom caps, fireflies, crystals). */
export const voxelGlowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
