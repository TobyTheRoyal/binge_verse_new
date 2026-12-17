import mongoose from "mongoose";
import { createPersonalAccount } from "./auth.js";
import { config } from "./config.js";
import { User } from "./db/models.js";
import { exportLibrary, restoreLibrary } from "./services/archive.js";

async function stdin() {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 64 * 1024 * 1024) throw new Error("Input too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  const action = process.argv[2];
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (!email || !config.MONGODB_URI || !["create", "export", "restore"].includes(action))
    throw new Error("Invalid configuration");
  await mongoose.connect(config.MONGODB_URI, {
    dbName: config.MONGODB_DB,
    autoIndex: false,
    autoCreate: false,
    maxPoolSize: 2,
    serverSelectionTimeoutMS: 10000,
  });
  if (action === "create") {
    await createPersonalAccount({
      email,
      name: process.env.OWNER_NAME,
      password: (await stdin()).replace(/\r?\n$/, ""),
    });
    console.log("Persönliches Konto angelegt.");
    return;
  }
  const owner = await User.findOne({ email }).select("_id").lean();
  if (!owner) throw new Error("Account missing");
  const userId = String(owner._id);
  if (action === "export") {
    process.stdout.write(JSON.stringify(await exportLibrary(userId, config.isProduction)) + "\n");
    return;
  }
  const counts = await restoreLibrary(userId, JSON.parse(await stdin()));
  console.log("Wiederhergestellt", counts);
}

try {
  await main();
} catch (error) {
  // Do not leak database URLs, passwords or archive contents into journald.
  console.error(
    error instanceof Error && error.message === "Target is not empty"
      ? "Abbruch. Das Zielkonto enthält bereits Daten."
      : "Vorgang fehlgeschlagen. Prüfe Datenbank, Konto, Passwort und ggf. die Sicherungsdatei.",
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
