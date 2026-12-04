const LOCAL_FILE_HEADER_SIG = 0x04034b50;
const CENTRAL_DIR_HEADER_SIG = 0x02014b50;
const EOCD_SIG = 0x06054b50;
const UTF8_FLAG = 0x0800;

export const MAX_ZIP_BYTES = 50 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 64;

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

export interface ReadZipOptions {
  maxBytes?: number;
  maxEntries?: number;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

/** Compute standard IEEE 802.3 CRC-32 checksum. */
export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Write a store-only (uncompressed) ZIP archive with UTF-8 filenames and CRC-32. */
export function createZip(entries: ZipEntry[]): Uint8Array {
  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new Error(`Too many zip entries (${entries.length} > ${MAX_ZIP_ENTRIES})`);
  }
  const encoder = new TextEncoder();
  const prepared = entries.map((entry) => ({
    nameBytes: encoder.encode(entry.name),
    data: entry.data,
    crc: crc32(entry.data),
  }));

  let localTotal = 0;
  let centralTotal = 0;
  for (const item of prepared) {
    localTotal += 30 + item.nameBytes.length + item.data.length;
    centralTotal += 46 + item.nameBytes.length;
  }
  const totalSize = localTotal + centralTotal + 22;
  if (totalSize > MAX_ZIP_BYTES) {
    throw new Error(`Zip archive exceeds maximum size (${totalSize} > ${MAX_ZIP_BYTES})`);
  }

  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);
  const offsets: number[] = [];
  let pos = 0;

  for (const item of prepared) {
    offsets.push(pos);
    view.setUint32(pos, LOCAL_FILE_HEADER_SIG, true);
    view.setUint16(pos + 4, 20, true); // version needed: 2.0
    view.setUint16(pos + 6, UTF8_FLAG, true);
    view.setUint16(pos + 8, 0, true); // compression: STORE
    view.setUint16(pos + 10, 0, true); // mod time
    view.setUint16(pos + 12, 0, true); // mod date
    view.setUint32(pos + 14, item.crc, true);
    view.setUint32(pos + 18, item.data.length, true);
    view.setUint32(pos + 22, item.data.length, true);
    view.setUint16(pos + 26, item.nameBytes.length, true);
    view.setUint16(pos + 28, 0, true); // extra length
    out.set(item.nameBytes, pos + 30);
    out.set(item.data, pos + 30 + item.nameBytes.length);
    pos += 30 + item.nameBytes.length + item.data.length;
  }

  const centralOffset = pos;
  for (let i = 0; i < prepared.length; i++) {
    const item = prepared[i];
    view.setUint32(pos, CENTRAL_DIR_HEADER_SIG, true);
    view.setUint16(pos + 4, 20, true); // version made by
    view.setUint16(pos + 6, 20, true); // version needed
    view.setUint16(pos + 8, UTF8_FLAG, true);
    view.setUint16(pos + 10, 0, true); // compression: STORE
    view.setUint16(pos + 12, 0, true); // mod time
    view.setUint16(pos + 14, 0, true); // mod date
    view.setUint32(pos + 16, item.crc, true);
    view.setUint32(pos + 20, item.data.length, true);
    view.setUint32(pos + 24, item.data.length, true);
    view.setUint16(pos + 28, item.nameBytes.length, true);
    view.setUint16(pos + 30, 0, true); // extra length
    view.setUint16(pos + 32, 0, true); // comment length
    view.setUint16(pos + 34, 0, true); // disk start
    view.setUint16(pos + 36, 0, true); // internal attrs
    view.setUint32(pos + 38, 0, true); // external attrs
    view.setUint32(pos + 42, offsets[i], true);
    out.set(item.nameBytes, pos + 46);
    pos += 46 + item.nameBytes.length;
  }

  const centralSize = pos - centralOffset;
  view.setUint32(pos, EOCD_SIG, true);
  view.setUint16(pos + 4, 0, true);
  view.setUint16(pos + 6, 0, true);
  view.setUint16(pos + 8, prepared.length, true);
  view.setUint16(pos + 10, prepared.length, true);
  view.setUint32(pos + 12, centralSize, true);
  view.setUint32(pos + 16, centralOffset, true);
  view.setUint16(pos + 20, 0, true); // comment length

  return out;
}

/** Read a store-only ZIP archive, validating bounds, headers, and CRC-32 checksums. */
export function readZip(bytes: Uint8Array, options: ReadZipOptions = {}): Map<string, Uint8Array> {
  const maxBytes = options.maxBytes ?? MAX_ZIP_BYTES;
  const maxEntries = options.maxEntries ?? MAX_ZIP_ENTRIES;

  if (bytes.length > maxBytes) {
    throw new Error("Archive is too large");
  }
  if (bytes.length < 22) {
    throw new Error("Invalid zip archive: file too small");
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const minOffset = Math.max(0, bytes.length - 22 - 65535);
  let eocdPos = -1;
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === EOCD_SIG) {
      const commentLen = view.getUint16(i + 20, true);
      if (i + 22 + commentLen === bytes.length) {
        eocdPos = i;
        break;
      }
    }
  }
  if (eocdPos < 0) {
    throw new Error("Invalid zip archive: missing central directory");
  }

  const diskNumber = view.getUint16(eocdPos + 4, true);
  const startDisk = view.getUint16(eocdPos + 6, true);
  const entriesOnDisk = view.getUint16(eocdPos + 8, true);
  const totalEntries = view.getUint16(eocdPos + 10, true);
  const centralSize = view.getUint32(eocdPos + 12, true);
  const centralOffset = view.getUint32(eocdPos + 16, true);

  if (diskNumber !== 0 || startDisk !== 0 || entriesOnDisk !== totalEntries) {
    throw new Error("Invalid zip archive: multi-disk archives are not supported");
  }
  if (totalEntries > maxEntries) {
    throw new Error(`Invalid zip archive: too many entries (${totalEntries} > ${maxEntries})`);
  }
  if (centralOffset + centralSize > eocdPos) {
    throw new Error("Invalid zip archive: central directory out of bounds");
  }

  const decoder = new TextDecoder("utf-8", { fatal: true });
  const files = new Map<string, Uint8Array>();
  let pos = centralOffset;
  let totalUncompressed = 0;

  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > centralOffset + centralSize) {
      throw new Error("Invalid zip archive: truncated central directory entry");
    }
    if (view.getUint32(pos, true) !== CENTRAL_DIR_HEADER_SIG) {
      throw new Error("Invalid zip archive: bad central directory signature");
    }

    const compression = view.getUint16(pos + 10, true);
    const expectedCrc = view.getUint32(pos + 16, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const uncompressedSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);

    const nextCentral = pos + 46 + nameLen + extraLen + commentLen;
    if (nextCentral > centralOffset + centralSize) {
      throw new Error("Invalid zip archive: central directory entry out of bounds");
    }
    if (compression !== 0) {
      throw new Error(`Unsupported zip compression method (${compression})`);
    }
    if (compressedSize !== uncompressedSize) {
      throw new Error("Invalid zip archive: size mismatch for stored entry");
    }

    totalUncompressed += uncompressedSize;
    if (totalUncompressed > maxBytes) {
      throw new Error("Invalid zip archive: extracted size exceeds limit");
    }

    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    if (!name || name.includes("\0")) {
      throw new Error("Invalid zip archive: invalid entry name");
    }

    if (localOffset + 30 > centralOffset) {
      throw new Error("Invalid zip archive: local header out of bounds");
    }
    if (view.getUint32(localOffset, true) !== LOCAL_FILE_HEADER_SIG) {
      throw new Error("Invalid zip archive: bad local header signature");
    }
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > centralOffset) {
      throw new Error("Invalid zip archive: entry data out of bounds");
    }

    const data = bytes.slice(dataStart, dataEnd);
    if (crc32(data) !== expectedCrc) {
      throw new Error(`Invalid zip archive: CRC-32 mismatch for ${name}`);
    }

    files.set(name, data);
    pos = nextCentral;
  }

  return files;
}
