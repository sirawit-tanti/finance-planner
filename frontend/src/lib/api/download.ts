import { env } from "../env";
import { getToken } from "../auth/session";
import { ApiError, NetworkError } from "./errors";

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Fetches a file from the API with the bearer token (a plain link cannot send it) and saves it. */
export async function downloadFile(
  path: string,
  query: Record<string, string | undefined>,
  filename: string,
): Promise<void> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, value);
  }
  const token = getToken();

  let response: Response;
  try {
    response = await fetch(`${env.VITE_API_URL}${path}?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new NetworkError();
  }

  if (!response.ok) {
    let message = "ดาวน์โหลดไม่สำเร็จ";
    try {
      const body: unknown = await response.json();
      const fromServer =
        typeof body === "object" && body !== null
          ? (body as { message?: unknown }).message
          : undefined;
      if (response.status === 422 && typeof fromServer === "string")
        message = fromServer;
    } catch {
      // keep the generic message
    }
    throw new ApiError(
      response.status,
      response.status === 401 ? "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่" : message,
    );
  }

  saveBlob(await response.blob(), filename);
}
