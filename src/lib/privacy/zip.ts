import { crc32 } from "node:zlib";

/** Tạo file .zip thuần Node: PKZIP phương thức STORE (không nén), tên file UTF-8. Đủ cho dữ liệu < 4 GB. */

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const UTF8_FLAG = 0x0800;
const VERSION = 20;

function dosDateTime(date: Date): { time: number; day: number } {
  const year = Math.min(2107, Math.max(1980, date.getUTCFullYear()));
  return {
    time: (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1),
    day: ((year - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate(),
  };
}

export function createZip(entries: readonly ZipEntry[], now = new Date()): Uint8Array {
  if (entries.length > 0xffff) throw new Error("Quá nhiều file trong ZIP");
  const { time, day } = dosDateTime(now);
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, "utf8");
    // Phần chung của local header và central directory (từ "version needed" tới "extra length").
    const common = Buffer.alloc(26);
    common.writeUInt16LE(VERSION, 0);
    common.writeUInt16LE(UTF8_FLAG, 2);
    common.writeUInt16LE(0, 4);
    common.writeUInt16LE(time, 6);
    common.writeUInt16LE(day, 8);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.byteLength, 14);
    common.writeUInt32LE(data.byteLength, 18);
    common.writeUInt16LE(nameBytes.length, 22);
    common.writeUInt16LE(0, 24);

    locals.push(Buffer.from("PK\x03\x04", "latin1"), common, nameBytes, Buffer.from(data.buffer, data.byteOffset, data.byteLength));

    const madeBy = Buffer.alloc(2);
    madeBy.writeUInt16LE(VERSION, 0);
    // comment length, disk, internal attrs (2 byte mỗi trường), external attrs (4), offset local header (4).
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    centrals.push(Buffer.from("PK\x01\x02", "latin1"), madeBy, common, tail, nameBytes);

    offset += 4 + common.length + nameBytes.length + data.byteLength;
  }

  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  if (offset + centralSize > 0xffffffff) throw new Error("ZIP quá lớn");
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", 0, "latin1");
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, ...centrals, end]));
}
