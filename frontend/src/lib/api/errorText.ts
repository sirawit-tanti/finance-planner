import { toFormErrors } from "./errors";

/** One line of text for any error (a general message, or the field messages joined). */
export function errorText(error: unknown): string {
  const { fields, message } = toFormErrors(error);

  return message ?? Object.values(fields).join(" / ");
}
