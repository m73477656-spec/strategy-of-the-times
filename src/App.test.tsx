import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import App from "./App";

describe("application shell", () => {
  it("shows that the campaign has not started before a scenario is loaded", () => {
    render(<App />);

    expect(
      screen.getByRole("heading", { name: "Strategy of the Times" })
    ).toBeDefined();
    expect(screen.getByText("Симуляция не запущена")).toBeDefined();
  });

  it("navigates to the development status view", () => {
    render(<App />);

    fireEvent.click(
      screen.getByRole("button", { name: "Состояние разработки" })
    );

    expect(
      screen.getByRole("heading", { name: "Состояние разработки" })
    ).toBeDefined();
  });

  it("does not present unverified world data as loaded", () => {
    render(<App />);

    expect(
      screen.getByText("Геоданные не подключены: пакет источников ещё проходит проверку.")
    ).toBeDefined();
  });
});