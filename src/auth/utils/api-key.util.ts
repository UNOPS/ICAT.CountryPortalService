import { createHash, timingSafeEqual } from 'crypto';

export function getConfiguredApiKeys(): string[] {
  return [process.env.API_KEY_1, process.env.API_KEY_2].filter(
    (key): key is string => Boolean(key),
  );
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

export function isValidApiKey(request: {
  headers: Record<string, string | string[] | undefined>;
}): boolean {
  const header = request.headers['api-key'];
  if (typeof header !== 'string' || header.length === 0) {
    return false;
  }

  const presented = sha256(header);
  // No short-circuit: timing must not reveal which key matched.
  let matched = false;
  for (const key of getConfiguredApiKeys()) {
    matched = timingSafeEqual(presented, sha256(key)) || matched;
  }
  return matched;
}
