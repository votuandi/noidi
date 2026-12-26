import { crc32 } from "node:zlib";

/**
 * Tạo file .zip thuần Node dạng luồng: PKZIP phương thức STORE (không nén), tên file UTF-8, dữ liệu < 4 GB.
 * Mỗi lần chỉ giữ một entry trong bộ nhớ; entry kế tiếp chỉ được lấy khi người nhận đọc tới.
 */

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

async function* zipChunks(
  entries: AsyncIterable<ZipEntry> | Iterable<ZipEntry>,
  now: Date,
): AsyncGenerator<Uint8Array, void> {
  const { time, day } = dosDateTime(now);
  const centrals: Buffer[] = [];
  let count = 0;
  let offset = 0;

  for await (const { name, data } of entries) {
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

    const madeBy = Buffer.alloc(2);
    madeBy.writeUInt16LE(VERSION, 0);
    // comment length, disk, internal attrs (2 byte mỗi trường), external attrs (4), offset local header (4).
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    centrals.push(Buffer.from("PK\x01\x02", "latin1"), madeBy, common, tail, nameBytes);
    count += 1;
    offset += 4 + common.length + nameBytes.length + data.byteLength;
    if (count > 0xffff || offset > 0xffffffff) throw new Error("ZIP quá lớn");

    yield Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), common, nameBytes]);
    if (data.byteLength > 0) yield data;
  }

  const central = Buffer.concat(centrals);
  if (offset + central.length > 0xffffffff) throw new Error("ZIP quá lớn");
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", 0, "latin1");
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  yield Buffer.concat([central, end]);
}

export function createZipStream(
  entries: AsyncIterable<ZipEntry> | Iterable<ZipEntry>,
  now = new Date(),
): ReadableStream<Uint8Array> {
  const chunks = zipChunks(entries, now);
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        const { done, value } = await chunks.next();
        if (done) controller.close();
        else controller.enqueue(value);
      },
      async cancel() {
        await chunks.return();
      },
    },
    // Không đọc trước khi có người nhận.
    { highWaterMark: 0 },
  );
}
