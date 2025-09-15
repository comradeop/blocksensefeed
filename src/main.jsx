import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./App.css";

console.log("LOADED src/main.jsx —", new Date().toISOString());

const el = document.getElementById("root");
if (!el) {
  throw new Error("Missing root element (#root). Check index.html");
}
createRoot(el).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
