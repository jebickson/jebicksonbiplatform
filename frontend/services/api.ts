export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

function detailText(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((item) => item.msg).join(" ");
  return "The request could not be completed.";
}

async function request(path: string, init: RequestInit = {}) {
  const response = await fetch("/api" + path, {
    ...init,
    headers: { ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}), ...init.headers },
    signal: init.signal ?? AbortSignal.timeout(85000),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(detailText(body?.detail), response.status);
  }
  return response;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  return (await request(path, init)).json();
}

export function upload<T>(path: string, body: FormData, onProgress: (value: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api" + path);
    xhr.timeout = 85000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round(100 * event.loaded / event.total));
    };
    xhr.onload = () => {
      const response = xhr.response as T & { detail?: unknown };
      if (xhr.status >= 200 && xhr.status < 300) resolve(response);
      else reject(new ApiError(detailText(response?.detail), xhr.status));
    };
    xhr.onerror = xhr.ontimeout = () => reject(new Error("The upload failed or timed out."));
    xhr.responseType = "json";
    xhr.send(body);
  });
}

export async function download(path: string, filename: string) {
  const response = await request(path, { method: "POST" });
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}
