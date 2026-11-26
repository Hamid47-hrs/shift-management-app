import { randomBytes, scrypt } from "node:crypto";

export function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, options, (error, key) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(`scrypt$${options.N}$${options.r}$${options.p}$${salt.toString("hex")}$${key.toString("hex")}`);
    });
  });
}
