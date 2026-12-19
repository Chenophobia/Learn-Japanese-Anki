import { validateCredentials } from "../src/server/auth/credentials.ts";
import { hashPassword } from "../src/server/auth/password.ts";
import { setPasswordHash } from "../src/server/auth/users.ts";
import { db } from "../src/server/db/index.ts";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main() {
  const username = process.env.SET_PASSWORD_USERNAME;
  const password = process.env.SET_PASSWORD_PASSWORD;

  if (!username || !password) {
    fail(
      "Usage: SET_PASSWORD_USERNAME=<username> SET_PASSWORD_PASSWORD=<password> npm run set-password\n" +
        "(Both must be set via environment variables, not argv, so the password does not land in shell history.)",
    );
  }

  const problem = validateCredentials(username, password);
  if (problem) fail(`Refusing to set password: ${problem}`);

  const changed = setPasswordHash(db, username, await hashPassword(password));
  if (!changed) {
    fail(`Refusing to set password: no user named "${username}" exists.`);
  }

  console.log(`Password updated for "${username}".`);
  process.exit(0);
}

await main();
