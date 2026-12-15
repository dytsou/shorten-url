import { createAuthPattern } from "../../src/lib/auth.js";

export const TEST_PATTERN_SECRET = "test-pattern-secret-0123456789abcdef";

/** In-memory stand-in for the TOKENS KV binding, enough for KvTokenStore. */
export function createTokenKv() {
  const rows = new Map();
  return {
    rows,
    async get(key, type) {
      const value = rows.get(key);
      if (value === undefined) return null;
      return type === "json" ? JSON.parse(value) : value;
    },
    async put(key, value) {
      rows.set(key, value);
    },
    async delete(key) {
      rows.delete(key);
    },
    async list({ prefix }) {
      const keys = [...rows.keys()].filter((key) => key.startsWith(prefix));
      return { keys: keys.map((name) => ({ name })), list_complete: true };
    },
  };
}

export function createAuthEnv(overrides = {}) {
  return {
    PATTERN_SECRET: TEST_PATTERN_SECRET,
    TOKENS: createTokenKv(),
    ...overrides,
  };
}

/** Mint a role token through the same issuer and store that the Worker verifies with. */
export async function mintToken(env, role = "member") {
  const pattern = await createAuthPattern(env);
  const { token } = await pattern.mintRoot({ role });
  return token;
}

export function bearerHeaders(token) {
  return { Authorization: `Bearer ${token}` };
}
