// Parse a JSON request body without throwing: a missing, empty or malformed body (or a JSON
// value that is not an object) gives {}. Routes then answer 401/400 instead of crashing with 500.
export async function readJsonObject(req: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await req.json()
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}
