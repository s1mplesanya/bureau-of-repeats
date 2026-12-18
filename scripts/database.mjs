export async function db(path, method = "GET", body, prefer = "return=minimal") {
  const { SUPABASE_URL:url, SUPABASE_SERVICE_ROLE_KEY:key } = process.env;
  if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  const response = await fetch(new URL("/rest/v1/" + path,url), {
    method, headers: { apikey:key, Authorization:`Bearer ${key}`, "Content-Type":"application/json", Prefer:prefer },
    body: body === undefined ? undefined : JSON.stringify(body), signal:AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`Database HTTP ${response.status}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
