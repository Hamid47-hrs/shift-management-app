import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const prefix = `scrypt$${options.N}$${options.r}$${options.p}$`;

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, options, (error, key) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return `${prefix}${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, storedHash: string | undefined) {
  const fields = storedHash?.startsWith(prefix) && storedHash.slice(prefix.length).match(/^([a-f0-9]{32})\$([a-f0-9]{128})$/);
  // Run scrypt for unknown users as well as accounts with a stored hash.
  const key = await deriveKey(password, fields ? Buffer.from(fields[1], "hex") : Buffer.alloc(16));
  return Boolean(fields && timingSafeEqual(key, Buffer.from(fields[2], "hex")));
}
