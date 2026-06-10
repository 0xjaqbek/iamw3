// Stub module for @wagmi/core's tempo/Connectors dynamic import of 'accounts'.
// This module is not a real dependency — it's part of wagmi's internal
// architecture for tempo connectors. We don't use tempo connectors, so this
// stub prevents Turbopack build failures.

export const Provider = {
  create: () => {
    throw new Error("accounts provider not available");
  },
};
