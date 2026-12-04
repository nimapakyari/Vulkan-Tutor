import { resolve } from "node:path";
import type { StorybookConfig } from "@storybook/react-vite";

export default {
  stories: ["./stories/**/*.stories.tsx"],
  framework: { name: "@storybook/react-vite", options: { builder: { viteConfigPath: resolve("vite.config.mjs") } } },
  viteFinal: (config) => ({
    ...config,
    root: resolve("."),
    plugins: config.plugins?.filter(plugin => !(plugin && typeof plugin === "object" &&
      "name" in plugin && plugin.name === "vulkan-local-api")),
  }),
} satisfies StorybookConfig;
