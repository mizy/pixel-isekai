// ZIP32, stored entries. The studio supplies six fixed ASCII filenames.
function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}

function header(central, name, length, checksum, offset) {
  const start = central ? 46 : 30;
  const bytes = new Uint8Array(start + name.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, central ? 0x02014b50 : 0x04034b50, true);
  if (central) {
    view.setUint16(4, 20, true);
    view.setUint32(42, offset, true);
  }
  const base = central ? 6 : 4;
  view.setUint16(base, 20, true);
  view.setUint16(base + 2, 0x800, true); // UTF-8
  view.setUint16(base + 8, 33, true); // 1980-01-01
  view.setUint32(base + 10, checksum, true);
  view.setUint32(base + 14, length, true);
  view.setUint32(base + 18, length, true);
  view.setUint16(base + 22, name.length, true);
  bytes.set(name, start);
  return bytes;
}

export function zipFiles(files) {
  const entries = [], directory = [];
  let offset = 0, size = 0;
  for (const file of files) {
    const name = new TextEncoder().encode(file.name);
    const data = Uint8Array.from(atob(file.base64), c => c.charCodeAt(0));
    const checksum = crc32(data);
    const local = header(false, name, data.length, checksum, offset);
    const central = header(true, name, data.length, checksum, offset);
    entries.push(local, data);
    directory.push(central);
    offset += local.length + data.length;
    size += central.length;
    if (offset + size >= 0xffffffff) throw new RangeError('Studio ZIP exceeds ZIP32 limit');
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...entries, ...directory, end], { type: 'application/zip' });
}
