type WebHost = Partial<Pick<typeof globalThis,
  'localStorage' | 'navigator' | 'matchMedia' | 'location' | 'document' | 'Blob' | 'URL' | 'setTimeout'
>> & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

/** Reading storage may itself throw in sandboxed or privacy-restricted pages. */
export function webDevices(host: WebHost = globalThis.window ?? {}) {
  function storage() {
    try {
      return host.localStorage ?? null;
    } catch {
      return null;
    }
  }

  function openAudio() {
    const Output = host.AudioContext ?? host.webkitAudioContext;
    return Output ? new Output() : null;
  }

  function lowDetail() {
    return (
      (host.navigator?.hardwareConcurrency ?? Infinity) <= 4 ||
      host.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      (!!host.location && new URLSearchParams(host.location.search).get('quality') === 'low')
    );
  }

  function downloadJson(filename: string, text: string): void {
    const { document, Blob, URL } = host;
    if (!document?.body || !Blob || !URL?.createObjectURL || !URL.revokeObjectURL || !host.setTimeout) {
      throw new Error('当前环境不支持文件下载');
    }
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const release = () => URL.revokeObjectURL(url);
    try {
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      host.setTimeout(release, 1000);
    } catch (error) {
      release();
      throw error;
    } finally {
      link.remove();
    }
  }

  function scratchCanvas(width: number, height: number) {
    // undefined means unused. null means unavailable or disposed.
    let context: CanvasRenderingContext2D | null | undefined;
    function get() {
      if (context !== undefined) return context;
      try {
        const canvas = host.document?.createElement('canvas');
        if (!canvas) {
          context = null;
          return null;
        }
        canvas.width = width;
        canvas.height = height;
        context = canvas.getContext('2d');
      } catch {
        context = null;
      }
      return context;
    }
    function dispose() {
      const canvas = context?.canvas;
      context = null;
      if (canvas) canvas.width = canvas.height = 0;
    }
    return { get, dispose };
  }

  return { storage, openAudio, lowDetail, downloadJson, scratchCanvas };
}
