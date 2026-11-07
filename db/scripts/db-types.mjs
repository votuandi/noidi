// Sinh src/lib/db/types.ts (kiểu dòng của từng bảng) từ DB đã áp migration. --check: so với file hiện có (CI).
import fs from "node:fs";
import path from "node:path";
import { connect, main, ROOT } from "./lib.mjs";

const TARGET = path.join(ROOT, "src/lib/db/types.ts");
const SCALARS = {
  uuid: "string", text: "string", varchar: "string", bpchar: "string", citext: "string", inet: "string",
  int2: "number", int4: "number", int8: "number", float4: "number", float8: "number", numeric: "number",
  bool: "boolean",
  timestamptz: "string", timestamp: "string", date: "string", time: "string", timetz: "string", interval: "string",
  json: "Json", jsonb: "Json",
};

function tsType(udt) {
  if (udt.startsWith("_")) return `${tsType(udt.slice(1))}[]`;
  const type = SCALARS[udt];
  if (!type) throw new Error(`chưa ánh xạ kiểu Postgres "${udt}" — bổ sung vào db/scripts/db-types.mjs`);
  return type;
}

const key = (name) => (/^[a-z_][a-z0-9_]*$/.test(name) ? name : JSON.stringify(name));

await main(async () => {
  const client = await connect();
  let rows;
  try {
    ({ rows } = await client.query(`
      select c.table_schema, c.table_name, c.column_name, c.udt_name, c.is_nullable = 'YES' as nullable
      from information_schema.columns c
      join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
      where c.table_schema in ('public', 'auth') and t.table_type = 'BASE TABLE'
      order by c.table_schema desc, c.table_name, c.ordinal_position`));
  } finally {
    await client.end();
  }
  if (!rows.length) throw new Error("DB chưa có bảng — chạy npm run db:migrate");
  const schemas = new Map();
  for (const row of rows) {
    const tables = schemas.get(row.table_schema) ?? new Map();
    schemas.set(row.table_schema, tables);
    const columns = tables.get(row.table_name) ?? [];
    tables.set(row.table_name, columns);
    columns.push(`      ${key(row.column_name)}: ${tsType(row.udt_name)}${row.nullable ? " | null" : ""};`);
  }
  const block = (schema) => [...schemas.get(schema)].map(([table, columns]) => `    ${key(table)}: {\n${columns.join("\n")}\n    };`).join("\n");
  const expected = `// Sinh tự động bởi \`npm run db:types\` (db/scripts/db-types.mjs) từ DB đã áp db/migrations — không sửa tay.
// CI so file này với DB dựng từ migration; lệch thì chạy lại lệnh trên.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
${block("public")}
  };
  auth: {
${block("auth")}
  };
};

/** Kiểu một dòng của bảng trong schema public. */
export type Tables<T extends keyof Database["public"]> = Database["public"][T];
`;
  if (process.argv.includes("--check")) {
    if (!fs.existsSync(TARGET) || fs.readFileSync(TARGET, "utf8").replace(/\r\n/g, "\n") !== expected) {
      throw new Error("src/lib/db/types.ts lệch với migration — chạy npm run db:types");
    }
    console.log("ĐẠT  kiểu DB khớp migration");
  } else {
    fs.writeFileSync(TARGET, expected);
    console.log("ĐẠT  đã ghi src/lib/db/types.ts");
  }
});
