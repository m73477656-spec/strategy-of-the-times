import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./app/styles/tokens.css";
import "./app/styles/app.css";

import App from "./App";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error('Application root element "#root" was not found.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
