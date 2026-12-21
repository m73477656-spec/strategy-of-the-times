import {
  bindSimulationWorker,
  type SimulationWorkerPort
} from "./simulation-worker";

// self is the DedicatedWorkerGlobalScope at runtime; the engine stays headless.
bindSimulationWorker(self as unknown as SimulationWorkerPort);
