export async function post(action: string, data: unknown) {
  const response = await fetch("/api/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(20000),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
export function message(err: unknown) {
  return err instanceof Error && err.name === "Error"
    ? err.message
    : "Connection failed. Please retry.";
}
