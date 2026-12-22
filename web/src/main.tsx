import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { WebApp } from "./WebApp";
import { WebErrorBoundary } from "./WebErrorBoundary";
import "./fonts.css";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <WebErrorBoundary>
      <WebApp />
    </WebErrorBoundary>
  </StrictMode>,
);
