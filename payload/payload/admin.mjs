"use client";

import React, { useEffect, useRef } from "react";
import { useConfig } from "@payloadcms/ui";
import { mountLibrary } from "../shared/library.mjs";
import "../shared/library.css";

export function WriteAltLink() {
  const { config } = useConfig();
  return React.createElement("a", { className: "nav__link", href: `${config.routes.admin}/writealt` }, "WriteAlt");
}

export function WriteAltPanel() {
  const { config } = useConfig();
  const api = config.routes.api;
  const root = useRef(null);
  useEffect(() => mountLibrary(root.current, {
    platform: "Payload",
    async request(action, input) {
      const list = action === "list";
      const url = `${api}/writealt-cms/${action}${list ? "?" + new URLSearchParams(input) : ""}`;
      const res = await fetch(url, list ? { cache: "no-store" } : {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input)
      });
      const value = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(value.message || "Access denied or the request failed.");
      return value;
    }
  }), [api]);
  return React.createElement("div", { ref: root });
}
