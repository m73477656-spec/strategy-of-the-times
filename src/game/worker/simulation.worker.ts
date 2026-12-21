import { advanceMonths } from "../engine/model";
import type { SimulationWorkerRequest, SimulationWorkerResponse } from "./protocol";

interface WorkerScope {
  addEventListener(
    type: "message",
    listener: (event: MessageEvent<SimulationWorkerRequest>) => void
  ): void;
  postMessage(message: SimulationWorkerResponse): void;
}

const workerScope = self as unknown as WorkerScope;

workerScope.addEventListener("message", (event) => {
  const request = event.data;
  if (request.type !== "ADVANCE_MONTHS") return;

  try {
    const state = advanceMonths(request.state, request.months);
    workerScope.postMessage({
      type: "ADVANCED",
      requestId: request.requestId,
      state
    });
  } catch (error) {
    workerScope.postMessage({
      type: "FAILED",
      requestId: request.requestId,
      message: error instanceof Error ? error.message : "Simulation worker failed."
    });
  }
});
