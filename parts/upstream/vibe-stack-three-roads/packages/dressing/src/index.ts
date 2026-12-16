export { buildRoadStreetscapePlan } from "./compile-road-streetscape.ts"
export { ROAD_DECORATION_ASSETS, roadDecorationAsset } from "./catalogue.ts"
export type { RoadDecorationAssetCategory, RoadDecorationAssetDefinition } from "./catalogue.ts"
export {
  MOTORWAY_BARRIER_ASSET_SLOTS,
  ROAD_STREETSCAPE_PRESETS,
  createSingleAssetStreetscapeTrack,
  isMotorwayBarrierAsset,
  streetscapePresetTracks,
} from "./presets.ts"
export type {
  RoadStreetscapePresetDefinition,
  RoadStreetscapePresetId,
} from "./presets.ts"
export { motorwayInfrastructureOverrides } from "./motorway-infrastructure-overrides.ts"
export type { MotorwayInfrastructureOverrides } from "./motorway-infrastructure-overrides.ts"
export {
  motorwayGantryVariant,
  parseMotorwayGantryVariant,
} from "./motorway-gantry-layout.ts"
export type {
  MotorwayGantryDisplay,
  MotorwayGantryLayout,
} from "./motorway-gantry-layout.ts"
export {
  motorwayRoadsideSignVariant,
  parseMotorwayRoadsideSignVariant,
} from "./motorway-roadside-sign-layout.ts"
export type {
  MotorwayRoadsideSignLayout,
} from "./motorway-roadside-sign-layout.ts"
export {
  MOTORWAY_SIGN_MATERIAL_PREFIX,
  isMotorwayLedTexture,
  motorwaySignBitmap,
  motorwaySignMaterialClass,
  overheadDirectionTextureId,
  parseMotorwaySignMaterialClass,
  roadsideDirectionTextureId,
} from "./motorway-sign-textures.ts"
export type {
  MotorwaySignBitmap,
  MotorwaySignTextureId,
} from "./motorway-sign-textures.ts"
export type {
  RoadDecorationDiagnostic,
  RoadDecorationInstance,
  RoadDecorationPlan,
  RoadDecorationProvenance,
  RoadDecorationSocket,
  RoadDecorationSocketKind,
  RoadDecorationTransform,
} from "./types.ts"
