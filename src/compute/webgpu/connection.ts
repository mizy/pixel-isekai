// A device can outlive many scenes. Detach the scene callback even if lost never settles.
function watchLoss(device: GPUDevice, disconnect: () => void) {
  let listener: (() => void) | undefined = disconnect;
  const lost = () => listener?.();
  void device.lost.then(lost, lost);
  return () => {
    listener = undefined;
  };
}

/** Lazily construct one disposable resource per shared device connection. */
export function createComputeConnection<T extends { dispose(): void }>(
  create: (device: GPUDevice) => T,
  onLoss?: () => void,
) {
  let device: GPUDevice | undefined;
  let detach: (() => void) | undefined;
  let resource: T | undefined;
  let closed = false;

  function connect(next?: GPUDevice) {
    if (closed || device === next) return;
    detach?.();
    resource?.dispose();
    resource = undefined;
    device = next;
    detach = next && watchLoss(next, () => {
      try {
        onLoss?.();
      } finally {
        connect();
      }
    });
  }
  return Object.freeze({
    connect,
    connected: () => !!device,
    current: () => resource,
    ensure: () => (device ? (resource ??= create(device)) : undefined),
    dispose() {
      connect();
      closed = true;
    },
  });
}
