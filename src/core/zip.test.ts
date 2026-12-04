import { describe, expect, it } from "vitest";
import { crc32, createZip, readZip } from "@/core/zip";

describe("zip", () => {
  it("computes standard CRC-32", () => {
    const bytes = new TextEncoder().encode("123456789");
    expect(crc32(bytes)).toBe(0xcbf43926);
  });

  it("round-trips text, binary, empty, and UTF-8 entries", () => {
    const json = new TextEncoder().encode(JSON.stringify({ version: 2, song: "사랑" }));
    const audio = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x00, 0xff, 0x42]);
    const empty = new Uint8Array(0);

    const archive = createZip([
      { name: "take.json", data: json },
      { name: "voice.webm", data: audio },
      { name: "노트.txt", data: empty },
    ]);

    const extracted = readZip(archive);
    expect([...extracted.keys()]).toEqual(["take.json", "voice.webm", "노트.txt"]);
    expect(extracted.get("take.json")).toEqual(json);
    expect(extracted.get("voice.webm")).toEqual(audio);
    expect(extracted.get("노트.txt")).toEqual(empty);
  });

  it("rejects truncated or non-zip data", () => {
    expect(() => readZip(new Uint8Array(10))).toThrow();
    expect(() => readZip(new TextEncoder().encode('{"score": 90}'))).toThrow();
  });

  it("rejects corrupted CRC-32", () => {
    const archive = createZip([
      { name: "take.json", data: new TextEncoder().encode("hello world") },
    ]);
    // Flip a byte in the file payload (right after the 30-byte local header + 9-byte filename).
    archive[39] ^= 0xff;
    expect(() => readZip(archive)).toThrow(/CRC-32/i);
  });

  it("rejects unsupported compression methods", () => {
    const archive = createZip([
      { name: "take.json", data: new TextEncoder().encode("hello") },
    ]);
    const view = new DataView(archive.buffer);
    // Find central directory header (0x02014b50) and change compression method from 0 to 8 (deflate).
    for (let i = 0; i <= archive.length - 4; i++) {
      if (view.getUint32(i, true) === 0x02014b50) {
        view.setUint16(i + 10, 8, true);
        break;
      }
    }
    expect(() => readZip(archive)).toThrow(/compression/i);
  });

  it("enforces size and entry count bounds", () => {
    const archive = createZip([
      { name: "a.txt", data: new Uint8Array(100) },
      { name: "b.txt", data: new Uint8Array(100) },
    ]);
    expect(() => readZip(archive, { maxBytes: 150 })).toThrow(/large/i);
    expect(() => readZip(archive, { maxEntries: 1 })).toThrow(/entries/i);
  });
});
