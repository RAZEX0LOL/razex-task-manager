import "dotenv/config";
import { randomUUID } from "node:crypto";

export function testDatabase(suite) {
  const url = new URL(process.env.TEST_MONGODB_URI || process.env.MONGODB_TEST_URI ||
    "mongodb://127.0.0.1:27017/task_manager_test");
  if (!/^mongodb(\+srv)?:$/.test(url.protocol) || !/^\/[\w-]*test[\w-]*$/i.test(url.pathname)) {
    throw new Error("Set TEST_MONGODB_URI to a dedicated test database");
  }
  url.pathname = "/tm_test_" + suite + "_" + randomUUID().replaceAll("-", "");
  return url.href;
}
