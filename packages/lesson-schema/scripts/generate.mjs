import fs from "node:fs";
import { generateTypes, GENERATED_FILE } from "./types.mjs";

fs.writeFileSync(GENERATED_FILE, (await generateTypes()).replace(/\r\n/g, "\n"), "utf8");
console.log("Đã ghi packages/lesson-schema/src/lesson.generated.ts");
