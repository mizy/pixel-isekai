type WebHost = Pick<Window, 'localStorage' | 'navigator' | 'matchMedia' | 'location'> & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

/** Reading storage may itself throw in sandboxed or privacy-restricted pages. */
export function webDevices(host: WebHost = window) {
  function storage() {
    try {
      return host.localStorage;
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
      host.navigator.hardwareConcurrency <= 4 ||
      host.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      new URLSearchParams(host.location.search).get('quality') === 'low'
    );
  }
  return { storage, openAudio, lowDetail };
}
