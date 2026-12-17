import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import mongoose from "mongoose";
import { exportLibrary, restoreLibrary } from "../services/archive.js";
import {
  EpisodeProgress,
  Library,
  LibraryEntry,
  Rating,
  User,
  WatchProgress,
  WatchlistItem,
} from "../db/models.js";

test(
  "private archive round trip, rollback and owner CLI",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 60000 },
  async () => {
    const dbName = "binge_archive_test_" + randomUUID().replaceAll("-", "");
    const uri = process.env.TEST_MONGODB_URI!;
    const cli = (action: string, input = "") =>
      spawnSync(process.execPath, ["dist-server/server/account.js", action], {
        input,
        encoding: "utf8",
        env: {
          ...process.env,
          MONGODB_URI: uri,
          MONGODB_DB: dbName,
          OWNER_EMAIL: "owner@example.org",
          OWNER_NAME: "Test",
          REGISTRATION_ENABLED: "false",
        },
      });
    await mongoose.connect(uri, { dbName });
    try {
      const { setName } = await mongoose.connection.db!.admin().command({ hello: 1 });
      if (!setName) throw new Error("TEST_MONGODB_URI must point to a replica set");
      const title = { tmdbId: 14, mediaType: "tv" as const, title: "Test", userId: "source" };
      const date = new Date("2014-12-01");
      await Rating.create({ ...title, seasonNumber: 3, seasonAirDate: "2014-10-10", rating: 9.5 });
      await Rating.collection.updateOne({ userId: "source" }, { $set: { updatedAt: date } });
      await Rating.create({ ...title, userId: "someone-else", rating: 2 });
      await WatchlistItem.create(title);
      await WatchProgress.create({ ...title, status: "WATCHING" });
      await EpisodeProgress.create({
        ...title,
        seasonNumber: 3,
        episodeNumber: 1,
        watchedAt: date,
      });
      await Library.create({ userId: "source", lists: ["Liste"] });
      await LibraryEntry.create({ ...title, note: "privat", lists: ["Liste"] });
      const archive = JSON.stringify(await exportLibrary("source", true));
      assert.doesNotMatch(archive, /userId|_id|passwordHash|demoExpiresAt/);
      const { data } = JSON.parse(archive);
      assert.equal(data.ratings.length, 1);
      assert.equal(data.ratings[0].updatedAt, date.toISOString());
      assert.equal(data.entries[0].note, "privat");
      const invalid = JSON.parse(archive);
      invalid.data.entries[0].userId = "attacker";
      await assert.rejects(restoreLibrary("target", invalid), /Invalid section/);
      delete invalid.data.entries[0].userId;
      delete invalid.data.entries[0].title;
      await assert.rejects(restoreLibrary("target", invalid));
      assert.equal(await Rating.countDocuments({ userId: "target" }), 0);
      const create = cli("create", "test-password-long-enough");
      assert.equal(create.status, 0, create.stderr);
      assert.equal((await User.findOne())?.role, "USER");
      const restore = cli("restore", archive);
      assert.equal(restore.status, 0, restore.stderr);
      const copy = cli("export");
      assert.equal(copy.status, 0, copy.stderr);
      assert.deepEqual(JSON.parse(copy.stdout).data, data);
      assert.match(cli("restore", archive).stderr, /bereits Daten/);
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
