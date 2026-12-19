import { validateCredentials } from "../src/server/auth/credentials.ts";
import { hashPassword } from "../src/server/auth/password.ts";
import { insertUser, usernameTaken } from "../src/server/auth/users.ts";
import { db } from "../src/server/db/index.ts";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main() {
  const username = process.env.CREATE_USER_USERNAME;
  const password = process.env.CREATE_USER_PASSWORD;

  if (!username || !password) {
    fail(
      "Usage: CREATE_USER_USERNAME=<username> CREATE_USER_PASSWORD=<password> npm run create-user\n" +
        "(Both must be set via environment variables, not argv, so the password does not land in shell history.)",
    );
  }

  const problem = validateCredentials(username, password);
  if (problem) fail(`Refusing to create user: ${problem}`);

  if (usernameTaken(db, username)) {
    fail(`Refusing to create user: username "${username}" is already taken.`);
  }

  const user = insertUser(db, username, await hashPassword(password), new Date().toISOString());
  if (!user) {
    fail(`Refusing to create user: username "${username}" is already taken.`);
  }

  console.log(`Created user "${user.username}" (id ${user.id}).`);
  process.exit(0);
}

await main();
