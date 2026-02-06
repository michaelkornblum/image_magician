const crypto = require("crypto");
const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const cors = require("cors");
const { initDb } = require("./db");
const { processImage } = require("./imagemagick");

const PORT = process.env.PORT || 4000;
const UPLOAD_DIR = path.join(__dirname, "uploads");
const PROCESSED_DIR = path.join(__dirname, "processed");
const PUBLIC_DIR = path.join(__dirname, "public");
const uploadNameById = new Map();

const ensureDir = (dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
};

const resolveCompressionFormat = (compression, originalExt) => {
  if (!compression || !compression.enabled) {
    return "original";
  }

  const format = String(compression.format || "original").toLowerCase();
  const losslessOnly = Boolean(compression.losslessOnly);
  if (!losslessOnly) {
    return format;
  }

  if (format === "jpeg" || format === "jpg") {
    return "png";
  }

  if (format === "original") {
    const normalizedExt = (originalExt || "").toLowerCase();
    if (normalizedExt === ".jpg" || normalizedExt === ".jpeg") {
      return "png";
    }
  }

  return format;
};

const resolveDownloadName = (originalName, params = {}) => {
  const sourceName = originalName || "image.png";
  const originalExt = path.extname(sourceName) || ".png";
  const rawBase = path.basename(sourceName, originalExt) || "image";
  const base = rawBase.replace(/-[a-f0-9]{8}$/i, "");
  const format = resolveCompressionFormat(params.compression, originalExt);
  const formatMap = {
    jpeg: ".jpg",
    jpg: ".jpg",
    png: ".png",
    webp: ".webp"
  };
  const ext = format === "original" ? originalExt : (formatMap[format] || originalExt);
  return `${base}-processed${ext}`;
};

const resolveOutputName = (prefix, imageId, params = {}) => {
  const originalExt = path.extname(imageId || "") || ".png";
  const base = path.basename(imageId || "image", originalExt) || "image";
  const format = resolveCompressionFormat(params.compression, originalExt);
  const formatMap = {
    jpeg: ".jpg",
    jpg: ".jpg",
    png: ".png",
    webp: ".webp"
  };
  const ext = format === "original" ? originalExt : (formatMap[format] || originalExt);
  return `${prefix}-${Date.now()}-${base}${ext}`;
};

ensureDir(UPLOAD_DIR);
ensureDir(PROCESSED_DIR);
ensureDir(path.join(__dirname, "data"));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const original = file.originalname || "upload";
    const parsed = path.parse(original);
    const base = (parsed.name || "upload")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 80);
    const ext = (parsed.ext || ".png").toLowerCase();
    const suffix = crypto.randomUUID().slice(0, 8);
    cb(null, `${base}-${suffix}${ext}`);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowed = [".jpg", ".jpeg", ".png", ".gif"];
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!allowed.includes(ext)) {
      cb(new Error("Unsupported file type"));
      return;
    }
    cb(null, true);
  },
  limits: {
    fileSize: 25 * 1024 * 1024
  }
});

const startServer = async () => {
  const db = await initDb(path.join(__dirname, "data", "imagewiz.sqlite"));
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: "10mb" }));

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/api/upload", upload.single("image"), (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: "No file uploaded" });
      return;
    }

    uploadNameById.set(req.file.filename, req.file.originalname);

    res.json({
      imageId: req.file.filename,
      originalName: req.file.originalname
    });
  });

  app.post("/api/preview", async (req, res) => {
    const { imageId, params } = req.body || {};
    if (!imageId) {
      res.status(400).json({ error: "imageId is required" });
      return;
    }

    const inputPath = path.join(UPLOAD_DIR, imageId);
    if (!fs.existsSync(inputPath)) {
      res.status(404).json({ error: "Image not found" });
      return;
    }

    const outputName = resolveOutputName("preview", imageId, params);
    const outputPath = path.join(PROCESSED_DIR, outputName);

    try {
      await processImage(inputPath, outputPath, params);
      res.sendFile(outputPath);
    } catch (err) {
      res.status(500).json({ error: "Preview failed" });
    }
  });

  app.post("/api/process", async (req, res) => {
    const { imageId, params, originalName } = req.body || {};
    if (!imageId) {
      res.status(400).json({ error: "imageId is required" });
      return;
    }

    const inputPath = path.join(UPLOAD_DIR, imageId);
    if (!fs.existsSync(inputPath)) {
      res.status(404).json({ error: "Image not found" });
      return;
    }

    const outputName = resolveOutputName("imagewiz", imageId, params);
    const outputPath = path.join(PROCESSED_DIR, outputName);

    try {
      await processImage(inputPath, outputPath, params);
      const sourceName = originalName || uploadNameById.get(imageId) || imageId;
      const downloadName = resolveDownloadName(sourceName, params);
      res.download(outputPath, downloadName);
    } catch (err) {
      res.status(500).json({ error: "Processing failed" });
    }
  });

  app.get("/api/presets", async (req, res) => {
    try {
      const presets = await db.getPresets();
      res.json({ presets });
    } catch (err) {
      res.status(500).json({ error: "Failed to load presets" });
    }
  });

  app.post("/api/presets", async (req, res) => {
    const { name, params } = req.body || {};
    if (!name || !params) {
      res.status(400).json({ error: "name and params are required" });
      return;
    }

    try {
      const preset = await db.createPreset(name, params);
      res.status(201).json({ preset });
    } catch (err) {
      res.status(500).json({ error: "Failed to save preset" });
    }
  });

  app.delete("/api/presets/:id", async (req, res) => {
    try {
      await db.deletePreset(req.params.id);
      res.status(204).end();
    } catch (err) {
      res.status(500).json({ error: "Failed to delete preset" });
    }
  });

  app.use(express.static(PUBLIC_DIR));

  app.get("*", (req, res) => {
    const indexPath = path.join(PUBLIC_DIR, "index.html");
    if (fs.existsSync(indexPath)) {
      res.sendFile(indexPath);
      return;
    }
    res.status(404).json({ error: "UI not built" });
  });

  app.listen(PORT, () => {
    console.log(`ImageWiz server running on ${PORT}`);
  });
};

startServer();
