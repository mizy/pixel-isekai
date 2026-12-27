// A device can outlive many scenes. Detach the scene callback even if lost never settles.
function watchLoss(device: GPUDevice, disconnect: () => void) {
  let listener: (() => void) | undefined = disconnect;
  const lost = () => listener?.();
  void device.lost.then(lost, lost).catch(error => console.error('Compute disconnect failed', error));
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

  function replace(next?: GPUDevice) {
    const previous = resource;
    detach?.();
    resource = undefined;
    device = next;
    detach = next && watchLoss(next, () => {
      try {
        onLoss?.();
      } finally {
        if (device === next) replace();
      }
    });
    // Cleanup may re-enter or throw. It can never reacquire the retired device.
    previous?.dispose();
  }
  return Object.freeze({
    connect(next?: GPUDevice) {
      if (!closed && device !== next) replace(next);
    },
    connected: () => !!device,
    current: () => resource,
    ensure: () => (device ? (resource ??= create(device)) : undefined),
    dispose() {
      if (closed) return;
      closed = true;
      replace();
    },
  });
}
