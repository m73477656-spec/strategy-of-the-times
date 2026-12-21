import type { WorkerResponse } from "./protocol";
import {
  createWorkerMessageRouter,
  type WorkerEnginePort,
  type WorkerMessageRouter
} from "./worker-router";

export interface WorkerMessageEventLike {
  readonly data: unknown;
}

export interface WorkerScopePort {
  addEventListener(
    type: "message",
    listener: (event: WorkerMessageEventLike) => void
  ): void;
  removeEventListener(
    type: "message",
    listener: (event: WorkerMessageEventLike) => void
  ): void;
  postMessage(message: WorkerResponse): void;
}

export interface AttachedSimulationWorker {
  readonly router: WorkerMessageRouter;
  handleMessage(message: unknown): Promise<readonly WorkerResponse[]>;
  dispose(): void;
}

/**
 * Attaches the engine router to a worker-like scope.
 *
 * The adapter is intentionally injected and platform-neutral, so its message
 * lifecycle can be tested without constructing a real browser Worker.
 */
export function attachSimulationWorker(
  scope: WorkerScopePort,
  engine: WorkerEnginePort
): AttachedSimulationWorker {
  const router = createWorkerMessageRouter(engine, (message) => {
    scope.postMessage(message);
  });
  let disposed = false;

  async function handleMessage(
    message: unknown
  ): Promise<readonly WorkerResponse[]> {
    if (disposed) {
      throw new Error("Simulation worker adapter has been disposed.");
    }

    const responses = await router.handle(message);
    for (const response of responses) {
      // Tick progress is posted as each tick commits by the router callback.
      if (response.type !== "TICK_PROGRESS") {
        scope.postMessage(response);
      }
    }
    return responses;
  }

  const listener = (event: WorkerMessageEventLike): void => {
    void handleMessage(event.data);
  };

  scope.addEventListener("message", listener);

  return Object.freeze({
    router,
    handleMessage,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      scope.removeEventListener("message", listener);
    }
  });
}
