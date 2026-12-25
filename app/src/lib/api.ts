import { normalizeWorkerUrl } from "./segments";
import type {
  HealthResponse,
  JobsListResponse,
  SingleJobResponse,
  SplitRequestPayload,
  SplitResponse,
  VideoInfoResponse,
  CookiesStatus,
} from "./types";

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string; message?: string };
    return data.error || data.message || `Permintaan gagal (HTTP ${res.status})`;
  } catch {
    return `Permintaan gagal (HTTP ${res.status})`;
  }
}

export class HttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export function isNotFoundError(err: unknown): boolean {
  return err instanceof HttpError && err.status === 404;
}

export function resolveWorkerAssetUrl(workerUrl: string, assetPath: string): string {
  if (!assetPath) return "";
  if (/^https?:\/\//i.test(assetPath)) return assetPath;
  const base = normalizeWorkerUrl(workerUrl);
  const path = assetPath.startsWith("/") ? assetPath : `/${assetPath}`;
  return `${base}${path}`;
}

export async function fetchHealth(workerUrl: string, timeoutMs = 8000): Promise<HealthResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${normalizeWorkerUrl(workerUrl)}/health`, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res));
    }
    return (await res.json()) as HealthResponse;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchVideoInfo(
  workerUrl: string,
  url: string,
  segmentSeconds: number
): Promise<VideoInfoResponse> {
  const res = await fetch(`${normalizeWorkerUrl(workerUrl)}/api/info`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: url.trim(), segmentSeconds }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return (await res.json()) as VideoInfoResponse;
}

export async function startYouTubeSplit(
  workerUrl: string,
  payload: SplitRequestPayload
): Promise<SplitResponse> {
  const res = await fetch(`${normalizeWorkerUrl(workerUrl)}/api/split`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return (await res.json()) as SplitResponse;
}

export function uploadAndSplitVideo(
  workerUrl: string,
  file: File,
  segmentSeconds: number,
  onUploadProgress?: (percent: number) => void
): Promise<SplitResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const endpoint = `${normalizeWorkerUrl(workerUrl)}/api/split-upload`;
    xhr.open("POST", endpoint, true);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
    xhr.setRequestHeader("X-Segment-Seconds", String(Math.max(5, Math.floor(segmentSeconds))));

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onUploadProgress?.(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as SplitResponse;
          resolve(parsed);
        } catch {
          reject(new Error("Respons worker tidak valid saat upload video."));
        }
      } else {
        try {
          const errObj = JSON.parse(xhr.responseText) as { error?: string; message?: string };
          reject(new Error(errObj.error || errObj.message || `Upload gagal (HTTP ${xhr.status})`));
        } catch {
          reject(new Error(`Upload gagal (HTTP ${xhr.status})`));
        }
      }
    };

    xhr.onerror = () => {
      reject(new Error("Gagal menghubungi Worker saat mengunggah video."));
    };

    xhr.onabort = () => {
      reject(new Error("Unggahan video dibatalkan."));
    };

    xhr.send(file);
  });
}

export async function fetchJobs(workerUrl: string): Promise<JobsListResponse> {
  const res = await fetch(`${normalizeWorkerUrl(workerUrl)}/api/jobs`, {
    method: "GET",
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return (await res.json()) as JobsListResponse;
}

export async function fetchJob(workerUrl: string, jobId: string): Promise<SingleJobResponse> {
  const res = await fetch(
    `${normalizeWorkerUrl(workerUrl)}/api/jobs/${encodeURIComponent(jobId)}`,
    {
      method: "GET",
      cache: "no-store",
    }
  );
  if (!res.ok) {
    throw new HttpError(await parseErrorMessage(res), res.status);
  }
  return (await res.json()) as SingleJobResponse;
}

export async function deleteJob(workerUrl: string, jobId: string): Promise<void> {
  const res = await fetch(
    `${normalizeWorkerUrl(workerUrl)}/api/jobs/${encodeURIComponent(jobId)}`,
    {
      method: "DELETE",
    }
  );
  if (!res.ok) {
    throw new HttpError(await parseErrorMessage(res), res.status);
  }
}

export async function deleteAllJobs(workerUrl: string): Promise<void> {
  const res = await fetch(`${normalizeWorkerUrl(workerUrl)}/api/jobs`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
}

export async function fetchCookiesStatus(workerUrl: string): Promise<CookiesStatus> {
  const res = await fetch(`${normalizeWorkerUrl(workerUrl)}/api/cookies/status`, {
    method: "GET",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res));
  return (await res.json()) as CookiesStatus;
}

export async function saveCookies(workerUrl: string, raw: string): Promise<CookiesStatus> {
  const res = await fetch(`${normalizeWorkerUrl(workerUrl)}/api/cookies`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw }),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res));
  return (await res.json()) as CookiesStatus;
}

export async function deleteCookies(workerUrl: string): Promise<CookiesStatus> {
  const res = await fetch(`${normalizeWorkerUrl(workerUrl)}/api/cookies`, { method: "DELETE" });
  if (!res.ok) throw new Error(await parseErrorMessage(res));
  return (await res.json()) as CookiesStatus;
}
