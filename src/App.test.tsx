import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import App from "./App";

describe("playable campaign interface", () => {
  it("starts a campaign and shows the political map workspace", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "Карта мира" })).toBeDefined();
    expect(screen.getByRole("button", { name: /Следующий месяц/ })).toBeDefined();
    expect(screen.getAllByText("ВАШЕ ГОСУДАРСТВО").length).toBeGreaterThan(0);
  });

  it("navigates to economy and diplomacy command panels", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /Экономика/ }));
    expect(screen.getByRole("heading", { name: "Экономика" })).toBeDefined();
    expect(screen.getByText("Налоговая ставка")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Дипломатия/ }));
    expect(screen.getByRole("heading", { name: "Дипломатия" })).toBeDefined();
  });

  it("can advance a month even when Web Workers are unavailable", () => {
    render(<App />);

    expect(screen.getByText("REV. 00000")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /Следующий месяц/ }));
    expect(screen.getByText("REV. 00001")).toBeDefined();
  });

  it("reports when browser storage is unavailable in the test environment", async () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Загрузить" }));
    expect(await screen.findByText("IndexedDB is unavailable in this browser.")).toBeDefined();
  });
});
