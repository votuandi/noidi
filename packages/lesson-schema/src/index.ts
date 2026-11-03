import Ajv from "ajv";
import schema from "../lesson.schema.json";
import type { Lesson } from "./lesson.generated";

export type * from "./lesson.generated";
export { schema as lessonSchema };

export type LessonError = { path: string; message: string };
export type LessonValidation = { ok: true; lesson: Lesson } | { ok: false; errors: LessonError[] };

const ajv = new Ajv({ allErrors: true, strict: true, allowUnionTypes: true });
const validate = ajv.compile<Lesson>(schema);

export function validateLesson(data: unknown): LessonValidation {
  if (validate(data)) return { ok: true, lesson: data };
  return {
    ok: false,
    errors: (validate.errors ?? []).map((error) => ({ path: error.instancePath, message: error.message ?? "không hợp lệ" })),
  };
}
