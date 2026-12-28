export async function api(path: string, data?: unknown, signal?: AbortSignal) {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : { signal },
  );
  if (!r.ok) throw Error("요청 실패");
  return r.json();
}
