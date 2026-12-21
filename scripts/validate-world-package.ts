import countryManifest from "../src/data/manifests/campaign-2025.json";
import territoryManifest from "../src/data/manifests/territorial-entities-2025.json";
import sourceManifest from "../data/sources/manifest.json";
import worldPackageManifest from "../data/packages/campaign-2025/manifest.json";
import { validateWorldPackage } from "../src/data/world-package/validate-package";

/** Pure release-check function; candidate packages remain valid but non-production-ready. */
export function validateBundledWorldPackage() {
  return validateWorldPackage(
    worldPackageManifest,
    countryManifest,
    territoryManifest,
    sourceManifest
  );
}
