import React, { useEffect, useRef } from "react";
import { useFetchClient } from "@strapi/strapi/admin";
import { Image } from "lucide-react";
import { mountLibrary } from "../shared/library.mjs";
import "../shared/library.css";

function Panel() {
  const root = useRef(null);
  const methods = useRef(null);
  methods.current = useFetchClient();
  useEffect(() => mountLibrary(root.current, {
    platform: "Strapi",
    async request(action, payload) {
      try {
        if (action === "list") return (await methods.current.get("/writealt-cms/list", { params: payload })).data;
        return (await methods.current.post("/writealt-cms/alt", payload)).data;
      } catch (error) { throw new Error(error.response?.data?.message || error.response?.data?.error?.message || "Access denied or the request failed."); }
    }
  }), []);
  return React.createElement("div", { ref: root });
}

export default {
  register(app) {
    app.addMenuLink({
      to: "plugins/writealt-cms",
      icon: Image,
      intlLabel: { id: "writealt-cms.name", defaultMessage: "WriteAlt" },
      Component: async () => ({ default: Panel }),
      permissions: [{ action: "plugin::upload.read", subject: null }]
    });
    app.registerPlugin({ id: "writealt-cms", name: "WriteAlt" });
  }
};
