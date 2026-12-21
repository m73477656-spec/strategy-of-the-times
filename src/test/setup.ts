import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";

import { useUiStore } from "../app/state/ui-store";

beforeEach(() => {
  useUiStore.setState({ activeView: "overview" });
});

afterEach(cleanup);
