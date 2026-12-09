export async function request<T = { ok: true }>(path: string, data?: object | FormData): Promise<T> {
  const form = data instanceof FormData;
  const response = await fetch(path, data === undefined ? { cache: "no-store" } : {
    method: "POST", headers: form ? undefined : { "Content-Type": "application/json" }, body: form ? data : JSON.stringify(data),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Please try again.");
  return body as T;
}
