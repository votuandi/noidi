import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createZip } from "./zip";

const text = (value: string) => new TextEncoder().encode(value);

describe("createZip", () => {
  it("ghi đúng header STORE, cờ UTF-8, CRC32 và central directory", () => {
    const zip = Buffer.from(createZip([{ name: "a.txt", data: text("123456789") }, { name: "thư/b.txt", data: text("") }]));
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    expect(zip.readUInt16LE(6)).toBe(0x0800);
    expect(zip.readUInt16LE(8)).toBe(0);
    // Giá trị kiểm chuẩn của CRC-32/ISO-HDLC cho "123456789".
    expect(zip.readUInt32LE(14)).toBe(0xcbf43926);
    expect(zip.readUInt32LE(18)).toBe(9);
    expect(zip.subarray(30, 35).toString()).toBe("a.txt");
    expect(zip.subarray(35, 44).toString()).toBe("123456789");

    const end = zip.length - 22;
    expect(zip.readUInt32LE(end)).toBe(0x06054b50);
    expect(zip.readUInt16LE(end + 10)).toBe(2);
    const central = zip.readUInt32LE(end + 16);
    expect(central + zip.readUInt32LE(end + 12)).toBe(end);
    expect(zip.readUInt32LE(central)).toBe(0x02014b50);
    const second = central + 46 + 5;
    expect(zip.readUInt32LE(second)).toBe(0x02014b50);
    expect(zip.readUInt32LE(zip.readUInt32LE(second + 42))).toBe(0x04034b50);
  });

  it("ZIP rỗng vẫn hợp lệ", () => {
    expect(createZip([])).toHaveLength(22);
  });

  const hasPython = (() => {
    try {
      execFileSync("python3", ["--version"], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  })();

  it.skipIf(!hasPython)("trình giải nén độc lập (Python zipfile) đọc được và CRC đúng", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "noidi-zip-"));
    try {
      const file = path.join(dir, "x.zip");
      writeFileSync(file, createZip([{ name: "data.json", data: text("{}") }, { name: "recordings/ghi-âm.wav", data: new Uint8Array([0, 255, 7]) }]));
      const script = "import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(ascii([(i.filename,z.read(i).hex()) for i in z.infolist()]))";
      const out = execFileSync("python3", ["-I", "-c", script, file], { encoding: "utf8" });
      expect(out.trim()).toBe("[('data.json', '7b7d'), ('recordings/ghi-\\xe2m.wav', '00ff07')]");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
