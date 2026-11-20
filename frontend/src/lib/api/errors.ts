/** The server answered with an error status. `errors` holds Laravel's per-field messages (422). */
export class ApiError extends Error {
  readonly status: number;
  readonly errors: Record<string, string[]>;

  constructor(
    status: number,
    message: string,
    errors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }
}

/** No answer at all: offline, DNS failure, server down. */
export class NetworkError extends Error {
  constructor(
    message = "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่",
  ) {
    super(message);
    this.name = "NetworkError";
  }
}

export interface FormErrors {
  /** field name => first message */
  fields: Record<string, string>;
  /** a message for the whole form, or null when field messages explain everything */
  message: string | null;
}

export function toFormErrors(error: unknown): FormErrors {
  if (error instanceof ApiError) {
    const fields: Record<string, string> = {};
    for (const [key, messages] of Object.entries(error.errors)) {
      const first = messages[0];
      if (first) fields[key] = first;
    }

    return {
      fields,
      message: Object.keys(fields).length > 0 ? null : error.message,
    };
  }
  if (error instanceof NetworkError) {
    return { fields: {}, message: error.message };
  }

  return { fields: {}, message: "เกิดข้อผิดพลาดที่ไม่คาดคิด กรุณาลองใหม่" };
}
