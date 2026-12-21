import sourceManifest from "../../data/sources/manifest.json";
import { validateSourceManifest } from "../src/data/provenance/source-record";

/** Importable build gate; release tooling must fail when status is invalid. */
export function validateBundledSourceManifest() {
  const report = validateSourceManifest(sourceManifest);

  if (report.status === "invalid") {
    throw new Error(
      `Source manifest validation failed: ${report.errors.join(", ")}`
    );
  }

  return report;
}
