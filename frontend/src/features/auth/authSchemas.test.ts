import { describe, expect, it } from "vitest";
import {
  fieldErrors,
  loginFormSchema,
  registerFormSchema,
} from "./authSchemas";

describe("loginFormSchema", () => {
  it("asks for both fields", () => {
    const result = loginFormSchema.safeParse({ email: "", password: "" });

    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = fieldErrors(result.error);
      expect(errors.email).toBe("กรุณากรอกอีเมล");
      expect(errors.password).toBe("กรุณากรอกรหัสผ่าน");
    }
  });

  it("rejects a malformed email and trims a valid one", () => {
    expect(
      loginFormSchema.safeParse({ email: "abc", password: "x" }).success,
    ).toBe(false);

    const ok = loginFormSchema.safeParse({ email: "  a@b.co ", password: "x" });
    expect(ok.success && ok.data.email).toBe("a@b.co");
  });
});

describe("registerFormSchema", () => {
  const valid = {
    name: "สมชาย",
    email: "a@b.co",
    password: "password123",
    confirmPassword: "password123",
  };

  it("accepts valid data", () => {
    expect(registerFormSchema.safeParse(valid).success).toBe(true);
  });

  it("requires at least 8 characters", () => {
    const result = registerFormSchema.safeParse({
      ...valid,
      password: "short",
      confirmPassword: "short",
    });

    expect(result.success).toBe(false);
    if (!result.success)
      expect(fieldErrors(result.error).password).toBe(
        "รหัสผ่านอย่างน้อย 8 ตัวอักษร",
      );
  });

  it("requires the two passwords to match", () => {
    const result = registerFormSchema.safeParse({
      ...valid,
      confirmPassword: "password124",
    });

    expect(result.success).toBe(false);
    if (!result.success)
      expect(fieldErrors(result.error).confirmPassword).toBe(
        "รหัสผ่านไม่ตรงกัน",
      );
  });
});
