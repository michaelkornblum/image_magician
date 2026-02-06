const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const run = (db, sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) {
        reject(err);
        return;
      }
      resolve(this);
    });
  });

const all = (db, sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(rows);
    });
  });

const initDb = async (dbPath) => {
  const resolvedPath = dbPath || path.join(__dirname, "data", "imagewiz.sqlite");
  const db = new sqlite3.Database(resolvedPath);

  await run(
    db,
    `CREATE TABLE IF NOT EXISTS presets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      params TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`
  );

  const getPresets = async () => {
    const rows = await all(db, "SELECT * FROM presets ORDER BY created_at DESC");
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      params: JSON.parse(row.params),
      createdAt: row.created_at
    }));
  };

  const createPreset = async (name, params) => {
    const createdAt = new Date().toISOString();
    const result = await run(
      db,
      "INSERT INTO presets (name, params, created_at) VALUES (?, ?, ?)",
      [name, JSON.stringify(params), createdAt]
    );

    return {
      id: result.lastID,
      name,
      params,
      createdAt
    };
  };

  const deletePreset = async (id) => {
    await run(db, "DELETE FROM presets WHERE id = ?", [id]);
  };

  return {
    getPresets,
    createPreset,
    deletePreset
  };
};

module.exports = { initDb };
