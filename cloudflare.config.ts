export default {
  name: "zen-hall",
  main: "./worker/index.js",
  compatibilityDate: "2026-12-09",
  assets: {
    directory: "./",
    binding: "ASSETS",
    runWorkerFirst: ["/api/*"]
  },
  durableObjects: {
    bindings: [
      {
        name: "ZEN_HALL",
        className: "ZenHallCoordinator"
      }
    ]
  },
  migrations: [
    {
      tag: "v1",
      newSqliteClasses: ["ZenHallCoordinator"]
    }
  ],
  observability: {
    enabled: true,
    logs: {
      enabled: true
    },
    traces: {
      enabled: true
    }
  }
};
