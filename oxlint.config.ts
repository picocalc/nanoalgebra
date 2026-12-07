import { defineConfig } from "@gameroman/config/oxlint/ts";

export default defineConfig({
  rules: { "typescript/unbound-method": "error" },
});
