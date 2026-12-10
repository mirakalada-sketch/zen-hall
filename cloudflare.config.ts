import { bindings, defineConfig, exports } from "cf/config";

export default defineConfig({
  worker: {
    name: "zen-hall",
    entrypoint: "./worker/index.js",
    compatibilityDate: "2026-12-09",
    assets: {
      runWorkerFirst: ["/api/*"]
    },
    env: {
      ASSETS: bindings.assets(),
      ZEN_HALL: bindings.durableObject({
        worker: "zen-hall",
        exportName: "ZenHallCoordinator"
      })
    },
    exports: {
      ZenHallCoordinator: exports.durableObject({
        storage: "sqlite"
      })
    },
    observability: {
      enabled: true,
      logs: { enabled: true },
      traces: { enabled: true }
    }
  }
});
