import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import EchoApp from "./EchoApp.tsx";
import PipewaveWrapper from "./PipewaveWrapper.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PipewaveWrapper>
      <EchoApp />
    </PipewaveWrapper>
  </StrictMode>,
);
