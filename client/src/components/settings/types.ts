import type { ProviderFieldValues } from "../provider-config";

/**
 * Update one editable Settings field. SettingsPanel owns every field in a
 * single ProviderFieldValues object, because Save writes all of them at once
 * (buildConfigUpdates); the per-provider sections only read and set fields.
 */
export type SetField = <K extends keyof ProviderFieldValues>(
  key: K,
  value: ProviderFieldValues[K],
) => void;
