export type SaveImportResult =
  | Readonly<{ kind: 'text'; text: string }>
  | Readonly<{ kind: 'cancel' | 'unavailable' | 'readError' }>;

type Complete = (result: SaveImportResult) => void;
export type PickSaveFile = (complete: Complete) => () => void;

export function webSaveImport(host: Pick<typeof globalThis, 'document' | 'FileReader'> = globalThis): PickSaveFile {
  return (complete: Complete | undefined) => {
    let input: HTMLInputElement | undefined;
    let reader: FileReader | undefined;

    function detachInput() {
      if (!input) return;
      const element = input;
      input = undefined;
      element.onchange = element.oncancel = null;
      element.remove();
    }

    function cancel() {
      if (!complete) return;
      complete = undefined;
      detachInput();
      if (reader) {
        const pending = reader;
        reader = undefined;
        pending.onload = pending.onerror = pending.onabort = null;
        if (pending.readyState === 1) pending.abort();
      }
    }

    function finish(result: SaveImportResult) {
      const notify = complete;
      cancel();
      notify?.(result);
    }

    function read() {
      if (!input) return;
      try {
        const file = input.files?.[0];
        detachInput();
        if (!file) return finish({ kind: 'cancel' });
        reader = new host.FileReader();
        reader.onload = () => finish({ kind: 'text', text: String(reader?.result ?? '') });
        reader.onerror = () => finish({ kind: 'readError' });
        reader.onabort = () => finish({ kind: 'cancel' });
        reader.readAsText(file);
      } catch {
        finish({ kind: 'readError' });
      }
    }

    try {
      input = host.document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.style.display = 'none';
      input.onchange = read;
      input.oncancel = () => { if (input) finish({ kind: 'cancel' }); };
      host.document.body.appendChild(input);
      input.click();
    } catch {
      finish({ kind: 'unavailable' });
    }
    return cancel;
  };
}
