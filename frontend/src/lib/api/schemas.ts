import { z } from "zod";

/** Money is always a decimal STRING in the API ("2665.46"), never a JSON number. */
export const moneyString = z
  .string()
  .regex(/^-?\d+(\.\d+)?$/, "รูปแบบจำนวนเงินไม่ถูกต้อง");

export const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  data_version: z.number(),
});
export type User = z.infer<typeof userSchema>;

export const authResponseSchema = z.object({
  user: userSchema,
  token: z.string().min(1),
});

export const meResponseSchema = z.object({ user: userSchema });
