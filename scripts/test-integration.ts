import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { runTests } from "./test-runner.js";

const database = process.env.TEST_MONGODB_URI
  ? null
  : await MongoMemoryReplSet.create({ replSet: { count: 1 } });
try {
  process.exitCode = await runTests(process.env.TEST_MONGODB_URI ?? database!.getUri());
} finally {
  await database?.stop();
}
