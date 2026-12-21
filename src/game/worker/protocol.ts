import type { GameState } from "../engine/model";

export interface AdvanceRequest {
  readonly type: "ADVANCE_MONTHS";
  readonly requestId: number;
  readonly state: GameState;
  readonly months: number;
}

export type SimulationWorkerRequest = AdvanceRequest;

export type SimulationWorkerResponse =
  | {
      readonly type: "ADVANCED";
      readonly requestId: number;
      readonly state: GameState;
    }
  | {
      readonly type: "FAILED";
      readonly requestId: number;
      readonly message: string;
    };
