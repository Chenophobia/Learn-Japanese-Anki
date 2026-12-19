import { connect, type Db } from "../../src/server/db/connect.ts";

export function createTestDb(): Db {
  return connect(":memory:");
}
