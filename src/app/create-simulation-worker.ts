/**
 * Creates the dedicated simulation worker.
 *
 * The worker adapter owns message transport and yields between daily commits;
 * the simulation package remains headless and has no browser dependencies.
 */
export function createSimulationWorker(): Worker {
  if (typeof Worker === "undefined") {
    throw new Error("Web Workers are not available in this environment.");
  }

  return new Worker(
    new URL("../workers/simulation.worker.ts", import.meta.url),
    {
      type: "module",
      name: "strategy-of-the-times-simulation"
    }
  );
}
