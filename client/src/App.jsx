import { useEffect, useMemo, useState } from "react";

const defaultParams = {
  resize: { enabled: true, width: 1024, height: 1024 },
  crop: { enabled: false, width: 800, height: 800, x: 0, y: 0 },
  trim: { enabled: false, fuzz: 5 },
  border: { enabled: false, size: 12, color: "#dfdfdf" },
  extent: { enabled: false, width: 1200, height: 1200, gravity: "Center", color: "#ffffff" },
  rotate: { enabled: false, degrees: 0 },
  grayscale: { enabled: false },
  negate: { enabled: false },
  gamma: { enabled: false, value: 1.0 },
  modulate: { enabled: false, brightness: 100, saturation: 100, hue: 100 },
  colorize: { enabled: false, color: "#ff6b35", amount: 30 },
  sepia: { enabled: false, threshold: 80 },
  solarize: { enabled: false, threshold: 50 },
  blur: { enabled: false, radius: 0, sigma: 2 },
  gaussianBlur: { enabled: false, radius: 0, sigma: 1 },
  sharpen: { enabled: false, radius: 0, sigma: 1 },
  unsharp: { enabled: false, radius: 0, sigma: 1, gain: 1, threshold: 0.05 },
  motionBlur: { enabled: false, radius: 0, sigma: 1, angle: 0 },
  selectiveBlur: { enabled: false, radius: 0, sigma: 1, threshold: 5 },
  brightness: { enabled: false, value: 0 },
  contrast: { enabled: false, value: 0 },
  noise: { enabled: false, type: "Gaussian", amount: 1 },
  despeckle: { enabled: false },
  waveletDenoise: { enabled: false, threshold: 5, softness: 0.2 },
  reduceNoise: { enabled: false, radius: 3 },
  median: { enabled: false, radius: 3 },
  kuwahara: { enabled: false, radius: 3, sigma: 2.5 },
  bilateralBlur: { enabled: false, width: 9, height: 9, intensity: 2, spatial: 2 },
  meanShift: { enabled: false, width: 7, height: 7, distance: 10 },
  adaptiveBlur: { enabled: false, radius: 3, sigma: 1 },
  swirl: { enabled: false, degrees: 90 },
  implode: { enabled: false, amount: 0.5 },
  wave: { enabled: false, amplitude: 5, wavelength: 50 },
  threshold: { enabled: false, value: 50 },
  blackThreshold: { enabled: false, value: 10 },
  whiteThreshold: { enabled: false, value: 90 },
  posterize: { enabled: false, levels: 4 },
  compression: { enabled: false, format: "original", quality: 85 },
  flip: { enabled: false },
  flop: { enabled: false }
};

const api = {
  upload: async (file) => {
    const form = new FormData();
    form.append("image", file);
    const res = await fetch("/api/upload", { method: "POST", body: form });
    if (!res.ok) {
      throw new Error("Upload failed");
    }
    return res.json();
  },
  preview: async (imageId, params) => {
    const res = await fetch("/api/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageId, params })
    });
    if (!res.ok) {
      throw new Error("Preview failed");
    }
    return res.blob();
  },
  process: async (imageId, params, originalName) => {
    const res = await fetch("/api/process", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageId, params, originalName })
    });
    if (!res.ok) {
      throw new Error("Processing failed");
    }
    return res.blob();
  },
  presets: async () => {
    const res = await fetch("/api/presets");
    if (!res.ok) {
      throw new Error("Failed to load presets");
    }
    return res.json();
  },
  savePreset: async (name, params) => {
    const res = await fetch("/api/presets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, params })
    });
    if (!res.ok) {
      throw new Error("Failed to save preset");
    }
    return res.json();
  },
  deletePreset: async (id) => {
    const res = await fetch(`/api/presets/${id}`, { method: "DELETE" });
    if (!res.ok) {
      throw new Error("Failed to delete preset");
    }
  }
};

const formatBytes = (bytes) => {
  if (!bytes) return "";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** idx).toFixed(1)} ${units[idx]}`;
};

const resolveProcessedName = (originalName, params) => {
  if (!originalName) {
    return "imagewiz-processed.png";
  }

  const lastDot = originalName.lastIndexOf(".");
  const rawBase = lastDot > 0 ? originalName.slice(0, lastDot) : originalName;
  const base = rawBase.replace(/-[a-f0-9]{8}$/i, "");
  const ext = lastDot > 0 ? originalName.slice(lastDot) : ".png";
  const compression = params?.compression;
  const enabled = Boolean(compression?.enabled);
  const losslessOnly = Boolean(compression?.losslessOnly);
  const format = enabled ? String(compression?.format || "original").toLowerCase() : "original";
  let outputFormat = format;

  if (losslessOnly && (format === "jpeg" || format === "jpg")) {
    outputFormat = "png";
  }

  if (losslessOnly && format === "original") {
    const extLower = ext.toLowerCase();
    if (extLower === ".jpg" || extLower === ".jpeg") {
      outputFormat = "png";
    }
  }

  const formatMap = {
    jpeg: ".jpg",
    jpg: ".jpg",
    png: ".png",
    webp: ".webp"
  };
  const outputExt = outputFormat === "original" ? ext : (formatMap[outputFormat] || ext);
  return `${base}-processed${outputExt}`;
};

const App = () => {
  const [imageId, setImageId] = useState("");
  const [imageMeta, setImageMeta] = useState(null);
  const [params, setParams] = useState(defaultParams);
  const [previewUrl, setPreviewUrl] = useState("");
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [error, setError] = useState("");
  const [presets, setPresets] = useState([]);
  const [presetName, setPresetName] = useState("");

  const hasImage = Boolean(imageId);

  const previewParams = useMemo(() => params, [params]);

  const loadPresets = async () => {
    try {
      const data = await api.presets();
      setPresets(data.presets || []);
    } catch (err) {
      setError("Could not load presets.");
    }
  };

  useEffect(() => {
    loadPresets();
  }, []);

  useEffect(() => {
    if (!hasImage) {
      return;
    }

    const handle = setTimeout(async () => {
      setIsPreviewing(true);
      setError("");
      try {
        const blob = await api.preview(imageId, previewParams);
        const nextUrl = URL.createObjectURL(blob);
        setPreviewUrl((prevUrl) => {
          if (prevUrl) {
            URL.revokeObjectURL(prevUrl);
          }
          return nextUrl;
        });
      } catch (err) {
        setError("Live preview failed.");
      } finally {
        setIsPreviewing(false);
      }
    }, 350);

    return () => clearTimeout(handle);
  }, [hasImage, imageId, previewParams]);

  useEffect(() => () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
  }, [previewUrl]);

  const updateParam = (section, changes) => {
    setParams((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        ...changes
      }
    }));
  };

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError("");
    setParams(defaultParams);
    setPreviewUrl("");
    setPresetName("");
    setImageMeta({ name: file.name, size: file.size });
    try {
      const data = await api.upload(file);
      setImageId(data.imageId);
    } catch (err) {
      setError("Upload failed. Check the file format.");
    }
  };

  const handleDownload = async () => {
    if (!hasImage) return;

    setError("");
    try {
      const blob = await api.process(imageId, params, imageMeta?.name);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = resolveProcessedName(imageMeta?.name, params);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError("Download failed.");
    }
  };

  const handleSavePreset = async () => {
    if (!presetName) {
      setError("Preset name is required.");
      return;
    }

    setError("");
    try {
      const data = await api.savePreset(presetName, params);
      setPresets((prev) => [data.preset, ...prev]);
      setPresetName("");
    } catch (err) {
      setError("Saving preset failed.");
    }
  };

  const applyPreset = (preset) => {
    setParams(preset.params);
  };

  const handleDeletePreset = async (id) => {
    try {
      await api.deletePreset(id);
      setPresets((prev) => prev.filter((preset) => preset.id !== id));
    } catch (err) {
      setError("Deleting preset failed.");
    }
  };

  return (
    <div className="app">
      <header className="hero">
        <div>
          <p className="eyebrow">ImageWiz</p>
          <h1>Make images shine with instant, non-destructive edits.</h1>
        </div>
        <div className="upload-card">
          <label className="file-input">
            <input type="file" accept="image/*" onChange={handleUpload} />
            <span>Upload image</span>
          </label>
          <div className="file-meta">
            {imageMeta ? (
              <>
                <span>{imageMeta.name}</span>
                <span>{formatBytes(imageMeta.size)}</span>
              </>
            ) : (
              <span>Supports JPG, PNG, GIF</span>
            )}
          </div>
        </div>
      </header>

      <main className="layout">
        <section className="panel preview">
          <div className="panel-header">
            <h2>Live preview</h2>
            <button
              type="button"
              className="primary"
              onClick={handleDownload}
              disabled={!hasImage}
            >
              Download
            </button>
          </div>
          <div className="preview-window">
            {previewUrl ? (
              <img src={previewUrl} alt="Preview" />
            ) : (
              <div className="placeholder">
                <p>Upload an image to start editing.</p>
              </div>
            )}
          </div>
          <div className="status-line">
            {isPreviewing ? "Rendering preview..." : error}
          </div>
        </section>

        <section className="panel controls">
          <h2>Adjustments</h2>

          <div className={`control-group ${params.resize.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.resize.enabled}
                onChange={(event) => updateParam("resize", { enabled: event.target.checked })}
              />
              Resize
            </label>
            <div className="control-body">
              <div className="inputs">
                <input
                  type="number"
                  min="64"
                  max="4000"
                  value={params.resize.width}
                  onChange={(event) => updateParam("resize", { width: event.target.value })}
                />
                <span>x</span>
                <input
                  type="number"
                  min="64"
                  max="4000"
                  value={params.resize.height}
                  onChange={(event) => updateParam("resize", { height: event.target.value })}
                />
              </div>
            </div>
          </div>

          <div className={`control-group ${params.rotate.enabled ? "" : "is-collapsed"}`}>
            <label className="label-row">
              <input
                type="checkbox"
                checked={params.rotate.enabled}
                onChange={(event) => updateParam("rotate", { enabled: event.target.checked })}
              />
              Rotate
              <span className="range-value">{params.rotate.degrees}°</span>
            </label>
            <div className="control-body">
              <input
                type="range"
                min="-180"
                max="180"
                value={params.rotate.degrees}
                onChange={(event) => updateParam("rotate", { degrees: event.target.value })}
              />
            </div>
          </div>

          <div className="control-group toggles">
            <label>
              <input
                type="checkbox"
                checked={params.grayscale.enabled}
                onChange={(event) =>
                  updateParam("grayscale", { enabled: event.target.checked })
                }
              />
              Grayscale
            </label>
            <label>
              <input
                type="checkbox"
                checked={params.negate.enabled}
                onChange={(event) =>
                  updateParam("negate", { enabled: event.target.checked })
                }
              />
              Negate
            </label>
            <label>
              <input
                type="checkbox"
                checked={params.flip.enabled}
                onChange={(event) => updateParam("flip", { enabled: event.target.checked })}
              />
              Flip vertical
            </label>
            <label>
              <input
                type="checkbox"
                checked={params.flop.enabled}
                onChange={(event) => updateParam("flop", { enabled: event.target.checked })}
              />
              Flip horizontal
            </label>
          </div>

          <div className={`control-group ${params.blur.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.blur.enabled}
                onChange={(event) => updateParam("blur", { enabled: event.target.checked })}
              />
              Blur
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div>
                  <span>Radius</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={params.blur.radius}
                    onChange={(event) => updateParam("blur", { radius: event.target.value })}
                  />
                  <span className="range-value">{params.blur.radius}</span>
                </div>
                <div>
                  <span>Sigma</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={params.blur.sigma}
                    onChange={(event) => updateParam("blur", { sigma: event.target.value })}
                  />
                  <span className="range-value">{params.blur.sigma}</span>
                </div>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.noise.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.noise.enabled}
                onChange={(event) => updateParam("noise", { enabled: event.target.checked })}
              />
              Noise
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div>
                  <span>Type</span>
                  <select
                    value={params.noise.type}
                    onChange={(event) => updateParam("noise", { type: event.target.value })}
                  >
                    <option value="Gaussian">Gaussian</option>
                    <option value="Uniform">Uniform</option>
                    <option value="Impulse">Impulse</option>
                    <option value="Laplacian">Laplacian</option>
                    <option value="Poisson">Poisson</option>
                    <option value="Random">Random</option>
                  </select>
                </div>
                <div>
                  <span>Amount</span>
                  <input
                    type="range"
                    min="0"
                    max="5"
                    step="0.1"
                    value={params.noise.amount}
                    onChange={(event) => updateParam("noise", { amount: event.target.value })}
                  />
                  <span className="range-value">{params.noise.amount}</span>
                </div>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.brightness.enabled ? "" : "is-collapsed"}`}>
            <label className="label-row">
              <input
                type="checkbox"
                checked={params.brightness.enabled}
                onChange={(event) => updateParam("brightness", { enabled: event.target.checked })}
              />
              Brightness
              <span className="range-value">{params.brightness.value}</span>
            </label>
            <div className="control-body">
              <input
                type="range"
                min="-100"
                max="100"
                value={params.brightness.value}
                onChange={(event) => updateParam("brightness", { value: event.target.value })}
              />
            </div>
          </div>

          <div className={`control-group ${params.contrast.enabled ? "" : "is-collapsed"}`}>
            <label className="label-row">
              <input
                type="checkbox"
                checked={params.contrast.enabled}
                onChange={(event) => updateParam("contrast", { enabled: event.target.checked })}
              />
              Contrast
              <span className="range-value">{params.contrast.value}</span>
            </label>
            <div className="control-body">
              <input
                type="range"
                min="-100"
                max="100"
                value={params.contrast.value}
                onChange={(event) => updateParam("contrast", { value: event.target.value })}
              />
            </div>
          </div>

          <h3 className="control-title">Geometry</h3>

          <div className={`control-group ${params.crop.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.crop.enabled}
                onChange={(event) => updateParam("crop", { enabled: event.target.checked })}
              />
              Crop
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div className="inputs">
                  <input
                    type="number"
                    min="1"
                    max="6000"
                    value={params.crop.width}
                    onChange={(event) => updateParam("crop", { width: event.target.value })}
                    aria-label="Crop width"
                  />
                  <span>x</span>
                  <input
                    type="number"
                    min="1"
                    max="6000"
                    value={params.crop.height}
                    onChange={(event) => updateParam("crop", { height: event.target.value })}
                    aria-label="Crop height"
                  />
                </div>
                <div className="inputs">
                  <input
                    type="number"
                    min="0"
                    max="6000"
                    value={params.crop.x}
                    onChange={(event) => updateParam("crop", { x: event.target.value })}
                    aria-label="Crop x offset"
                  />
                  <span>+</span>
                  <input
                    type="number"
                    min="0"
                    max="6000"
                    value={params.crop.y}
                    onChange={(event) => updateParam("crop", { y: event.target.value })}
                    aria-label="Crop y offset"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.trim.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.trim.enabled}
                onChange={(event) => updateParam("trim", { enabled: event.target.checked })}
              />
              Trim
            </label>
            <div className="control-body">
              <div>
                <span>Fuzz</span>
                <input
                  type="range"
                  min="0"
                  max="30"
                  value={params.trim.fuzz}
                  onChange={(event) => updateParam("trim", { fuzz: event.target.value })}
                />
                <span className="range-value">{params.trim.fuzz}%</span>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.border.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.border.enabled}
                onChange={(event) => updateParam("border", { enabled: event.target.checked })}
              />
              Border
            </label>
            <div className="control-body">
              <div className="inputs">
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={params.border.size}
                  onChange={(event) => updateParam("border", { size: event.target.value })}
                />
                <input
                  type="color"
                  value={params.border.color}
                  onChange={(event) => updateParam("border", { color: event.target.value })}
                  aria-label="Border color"
                />
              </div>
            </div>
          </div>

          <div className={`control-group ${params.extent.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.extent.enabled}
                onChange={(event) => updateParam("extent", { enabled: event.target.checked })}
              />
              Extend canvas
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div className="inputs">
                  <input
                    type="number"
                    min="1"
                    max="8000"
                    value={params.extent.width}
                    onChange={(event) => updateParam("extent", { width: event.target.value })}
                  />
                  <span>x</span>
                  <input
                    type="number"
                    min="1"
                    max="8000"
                    value={params.extent.height}
                    onChange={(event) => updateParam("extent", { height: event.target.value })}
                  />
                </div>
                <div className="inputs">
                  <select
                    value={params.extent.gravity}
                    onChange={(event) => updateParam("extent", { gravity: event.target.value })}
                  >
                    <option value="Center">Center</option>
                    <option value="North">North</option>
                    <option value="South">South</option>
                    <option value="East">East</option>
                    <option value="West">West</option>
                    <option value="NorthEast">NorthEast</option>
                    <option value="NorthWest">NorthWest</option>
                    <option value="SouthEast">SouthEast</option>
                    <option value="SouthWest">SouthWest</option>
                  </select>
                  <input
                    type="color"
                    value={params.extent.color}
                    onChange={(event) => updateParam("extent", { color: event.target.value })}
                    aria-label="Extend background color"
                  />
                </div>
              </div>
            </div>
          </div>

          <h3 className="control-title">Tone & color</h3>

          <div className={`control-group ${params.gamma.enabled ? "" : "is-collapsed"}`}>
            <label className="label-row">
              <input
                type="checkbox"
                checked={params.gamma.enabled}
                onChange={(event) => updateParam("gamma", { enabled: event.target.checked })}
              />
              Gamma
              <span className="range-value">{params.gamma.value}</span>
            </label>
            <div className="control-body">
              <input
                type="range"
                min="0.1"
                max="3"
                step="0.1"
                value={params.gamma.value}
                onChange={(event) => updateParam("gamma", { value: event.target.value })}
              />
            </div>
          </div>

          <div className={`control-group ${params.modulate.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.modulate.enabled}
                onChange={(event) => updateParam("modulate", { enabled: event.target.checked })}
              />
              Modulate
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div>
                  <span>Brightness</span>
                  <input
                    type="range"
                    min="0"
                    max="200"
                    value={params.modulate.brightness}
                    onChange={(event) =>
                      updateParam("modulate", { brightness: event.target.value })
                    }
                  />
                  <span className="range-value">{params.modulate.brightness}</span>
                </div>
                <div>
                  <span>Saturation</span>
                  <input
                    type="range"
                    min="0"
                    max="200"
                    value={params.modulate.saturation}
                    onChange={(event) =>
                      updateParam("modulate", { saturation: event.target.value })
                    }
                  />
                  <span className="range-value">{params.modulate.saturation}</span>
                </div>
                <div>
                  <span>Hue</span>
                  <input
                    type="range"
                    min="0"
                    max="200"
                    value={params.modulate.hue}
                    onChange={(event) => updateParam("modulate", { hue: event.target.value })}
                  />
                  <span className="range-value">{params.modulate.hue}</span>
                </div>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.colorize.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.colorize.enabled}
                onChange={(event) => updateParam("colorize", { enabled: event.target.checked })}
              />
              Colorize
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div className="inputs">
                  <input
                    type="color"
                    value={params.colorize.color}
                    onChange={(event) => updateParam("colorize", { color: event.target.value })}
                  />
                  <span>Amount</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={params.colorize.amount}
                  onChange={(event) => updateParam("colorize", { amount: event.target.value })}
                />
                <span className="range-value">{params.colorize.amount}%</span>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.sepia.enabled ? "" : "is-collapsed"}`}>
            <label className="label-row">
              <input
                type="checkbox"
                checked={params.sepia.enabled}
                onChange={(event) => updateParam("sepia", { enabled: event.target.checked })}
              />
              Sepia
              <span className="range-value">{params.sepia.threshold}%</span>
            </label>
            <div className="control-body">
              <input
                type="range"
                min="0"
                max="100"
                value={params.sepia.threshold}
                onChange={(event) => updateParam("sepia", { threshold: event.target.value })}
              />
            </div>
          </div>

          <div className={`control-group ${params.solarize.enabled ? "" : "is-collapsed"}`}>
            <label className="label-row">
              <input
                type="checkbox"
                checked={params.solarize.enabled}
                onChange={(event) => updateParam("solarize", { enabled: event.target.checked })}
              />
              Solarize
              <span className="range-value">{params.solarize.threshold}%</span>
            </label>
            <div className="control-body">
              <input
                type="range"
                min="0"
                max="100"
                value={params.solarize.threshold}
                onChange={(event) => updateParam("solarize", { threshold: event.target.value })}
              />
            </div>
          </div>

          <h3 className="control-title">Sharpen & blur</h3>

          <div className={`control-group ${params.gaussianBlur.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.gaussianBlur.enabled}
                onChange={(event) =>
                  updateParam("gaussianBlur", { enabled: event.target.checked })
                }
              />
              Gaussian blur
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div>
                  <span>Radius</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={params.gaussianBlur.radius}
                    onChange={(event) =>
                      updateParam("gaussianBlur", { radius: event.target.value })
                    }
                  />
                  <span className="range-value">{params.gaussianBlur.radius}</span>
                </div>
                <div>
                  <span>Sigma</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={params.gaussianBlur.sigma}
                    onChange={(event) =>
                      updateParam("gaussianBlur", { sigma: event.target.value })
                    }
                  />
                  <span className="range-value">{params.gaussianBlur.sigma}</span>
                </div>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.sharpen.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.sharpen.enabled}
                onChange={(event) => updateParam("sharpen", { enabled: event.target.checked })}
              />
              Sharpen
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div>
                  <span>Radius</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={params.sharpen.radius}
                    onChange={(event) => updateParam("sharpen", { radius: event.target.value })}
                  />
                  <span className="range-value">{params.sharpen.radius}</span>
                </div>
                <div>
                  <span>Sigma</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={params.sharpen.sigma}
                    onChange={(event) => updateParam("sharpen", { sigma: event.target.value })}
                  />
                  <span className="range-value">{params.sharpen.sigma}</span>
                </div>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.unsharp.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.unsharp.enabled}
                onChange={(event) => updateParam("unsharp", { enabled: event.target.checked })}
              />
              Unsharp mask
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div>
                  <span>Radius</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={params.unsharp.radius}
                    onChange={(event) => updateParam("unsharp", { radius: event.target.value })}
                  />
                  <span className="range-value">{params.unsharp.radius}</span>
                </div>
                <div>
                  <span>Sigma</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={params.unsharp.sigma}
                    onChange={(event) => updateParam("unsharp", { sigma: event.target.value })}
                  />
                  <span className="range-value">{params.unsharp.sigma}</span>
                </div>
                <div>
                  <span>Gain</span>
                  <input
                    type="range"
                    min="0"
                    max="3"
                    step="0.1"
                    value={params.unsharp.gain}
                    onChange={(event) => updateParam("unsharp", { gain: event.target.value })}
                  />
                  <span className="range-value">{params.unsharp.gain}</span>
                </div>
                <div>
                  <span>Threshold</span>
                  <input
                    type="range"
                    min="0"
                    max="0.5"
                    step="0.01"
                    value={params.unsharp.threshold}
                    onChange={(event) => updateParam("unsharp", { threshold: event.target.value })}
                  />
                  <span className="range-value">{params.unsharp.threshold}</span>
                </div>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.motionBlur.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.motionBlur.enabled}
                onChange={(event) =>
                  updateParam("motionBlur", { enabled: event.target.checked })
                }
              />
              Motion blur
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div>
                  <span>Radius</span>
                  <input
                    type="range"
                    min="0"
                    max="20"
                    value={params.motionBlur.radius}
                    onChange={(event) =>
                      updateParam("motionBlur", { radius: event.target.value })
                    }
                  />
                  <span className="range-value">{params.motionBlur.radius}</span>
                </div>
                <div>
                  <span>Sigma</span>
                  <input
                    type="range"
                    min="0"
                    max="20"
                    value={params.motionBlur.sigma}
                    onChange={(event) =>
                      updateParam("motionBlur", { sigma: event.target.value })
                    }
                  />
                  <span className="range-value">{params.motionBlur.sigma}</span>
                </div>
                <div>
                  <span>Angle</span>
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    value={params.motionBlur.angle}
                    onChange={(event) =>
                      updateParam("motionBlur", { angle: event.target.value })
                    }
                  />
                  <span className="range-value">{params.motionBlur.angle}°</span>
                </div>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.selectiveBlur.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.selectiveBlur.enabled}
                onChange={(event) =>
                  updateParam("selectiveBlur", { enabled: event.target.checked })
                }
              />
              Selective blur
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div>
                  <span>Radius</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={params.selectiveBlur.radius}
                    onChange={(event) =>
                      updateParam("selectiveBlur", { radius: event.target.value })
                    }
                  />
                  <span className="range-value">{params.selectiveBlur.radius}</span>
                </div>
                <div>
                  <span>Sigma</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={params.selectiveBlur.sigma}
                    onChange={(event) =>
                      updateParam("selectiveBlur", { sigma: event.target.value })
                    }
                  />
                  <span className="range-value">{params.selectiveBlur.sigma}</span>
                </div>
                <div>
                  <span>Threshold</span>
                  <input
                    type="range"
                    min="0"
                    max="50"
                    value={params.selectiveBlur.threshold}
                    onChange={(event) =>
                      updateParam("selectiveBlur", { threshold: event.target.value })
                    }
                  />
                  <span className="range-value">{params.selectiveBlur.threshold}%</span>
                </div>
              </div>
            </div>
          </div>

          <h3 className="control-title">Noise & denoise</h3>

          <div className="control-group">
            <label>
              <input
                type="checkbox"
                checked={params.despeckle.enabled}
                onChange={(event) => updateParam("despeckle", { enabled: event.target.checked })}
              />
              Despeckle
            </label>
          </div>

          <div className={`control-group ${params.waveletDenoise.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.waveletDenoise.enabled}
                onChange={(event) =>
                  updateParam("waveletDenoise", { enabled: event.target.checked })
                }
              />
              Wavelet denoise
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div>
                  <span>Threshold</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={params.waveletDenoise.threshold}
                    onChange={(event) =>
                      updateParam("waveletDenoise", { threshold: event.target.value })
                    }
                  />
                  <span className="range-value">{params.waveletDenoise.threshold}%</span>
                </div>
                <div>
                  <span>Softness</span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={params.waveletDenoise.softness}
                    onChange={(event) =>
                      updateParam("waveletDenoise", { softness: event.target.value })
                    }
                  />
                  <span className="range-value">{params.waveletDenoise.softness}</span>
                </div>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.reduceNoise.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.reduceNoise.enabled}
                onChange={(event) => updateParam("reduceNoise", { enabled: event.target.checked })}
              />
              Reduce noise
            </label>
            <div className="control-body">
              <div>
                <span>Radius</span>
                <input
                  type="range"
                  min="0"
                  max="10"
                  value={params.reduceNoise.radius}
                  onChange={(event) => updateParam("reduceNoise", { radius: event.target.value })}
                />
                <span className="range-value">{params.reduceNoise.radius}</span>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.median.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.median.enabled}
                onChange={(event) => updateParam("median", { enabled: event.target.checked })}
              />
              Median filter
            </label>
            <div className="control-body">
              <div>
                <span>Radius</span>
                <input
                  type="range"
                  min="0"
                  max="10"
                  value={params.median.radius}
                  onChange={(event) => updateParam("median", { radius: event.target.value })}
                />
                <span className="range-value">{params.median.radius}</span>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.kuwahara.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.kuwahara.enabled}
                onChange={(event) => updateParam("kuwahara", { enabled: event.target.checked })}
              />
              Kuwahara
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div>
                  <span>Radius</span>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={params.kuwahara.radius}
                    onChange={(event) => updateParam("kuwahara", { radius: event.target.value })}
                  />
                  <span className="range-value">{params.kuwahara.radius}</span>
                </div>
                <div>
                  <span>Sigma</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    step="0.1"
                    value={params.kuwahara.sigma}
                    onChange={(event) => updateParam("kuwahara", { sigma: event.target.value })}
                  />
                  <span className="range-value">{params.kuwahara.sigma}</span>
                </div>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.bilateralBlur.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.bilateralBlur.enabled}
                onChange={(event) =>
                  updateParam("bilateralBlur", { enabled: event.target.checked })
                }
              />
              Bilateral blur
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div className="inputs">
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={params.bilateralBlur.width}
                    onChange={(event) =>
                      updateParam("bilateralBlur", { width: event.target.value })
                    }
                    aria-label="Bilateral width"
                  />
                  <span>x</span>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={params.bilateralBlur.height}
                    onChange={(event) =>
                      updateParam("bilateralBlur", { height: event.target.value })
                    }
                    aria-label="Bilateral height"
                  />
                </div>
                <div>
                  <span>Intensity sigma</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    step="0.1"
                    value={params.bilateralBlur.intensity}
                    onChange={(event) =>
                      updateParam("bilateralBlur", { intensity: event.target.value })
                    }
                  />
                  <span className="range-value">{params.bilateralBlur.intensity}</span>
                </div>
                <div>
                  <span>Spatial sigma</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    step="0.1"
                    value={params.bilateralBlur.spatial}
                    onChange={(event) =>
                      updateParam("bilateralBlur", { spatial: event.target.value })
                    }
                  />
                  <span className="range-value">{params.bilateralBlur.spatial}</span>
                </div>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.meanShift.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.meanShift.enabled}
                onChange={(event) => updateParam("meanShift", { enabled: event.target.checked })}
              />
              Mean shift
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div className="inputs">
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={params.meanShift.width}
                    onChange={(event) => updateParam("meanShift", { width: event.target.value })}
                    aria-label="Mean shift width"
                  />
                  <span>x</span>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={params.meanShift.height}
                    onChange={(event) => updateParam("meanShift", { height: event.target.value })}
                    aria-label="Mean shift height"
                  />
                </div>
                <div>
                  <span>Distance</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={params.meanShift.distance}
                    onChange={(event) => updateParam("meanShift", { distance: event.target.value })}
                  />
                  <span className="range-value">{params.meanShift.distance}%</span>
                </div>
              </div>
            </div>
          </div>

          <div className={`control-group ${params.adaptiveBlur.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.adaptiveBlur.enabled}
                onChange={(event) =>
                  updateParam("adaptiveBlur", { enabled: event.target.checked })
                }
              />
              Adaptive blur
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div>
                  <span>Radius</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={params.adaptiveBlur.radius}
                    onChange={(event) => updateParam("adaptiveBlur", { radius: event.target.value })}
                  />
                  <span className="range-value">{params.adaptiveBlur.radius}</span>
                </div>
                <div>
                  <span>Sigma</span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={params.adaptiveBlur.sigma}
                    onChange={(event) => updateParam("adaptiveBlur", { sigma: event.target.value })}
                  />
                  <span className="range-value">{params.adaptiveBlur.sigma}</span>
                </div>
              </div>
            </div>
          </div>

          <h3 className="control-title">Distortions</h3>

          <div className={`control-group ${params.swirl.enabled ? "" : "is-collapsed"}`}>
            <label className="label-row">
              <input
                type="checkbox"
                checked={params.swirl.enabled}
                onChange={(event) => updateParam("swirl", { enabled: event.target.checked })}
              />
              Swirl
              <span className="range-value">{params.swirl.degrees}°</span>
            </label>
            <div className="control-body">
              <input
                type="range"
                min="-360"
                max="360"
                value={params.swirl.degrees}
                onChange={(event) => updateParam("swirl", { degrees: event.target.value })}
              />
            </div>
          </div>

          <div className={`control-group ${params.implode.enabled ? "" : "is-collapsed"}`}>
            <label className="label-row">
              <input
                type="checkbox"
                checked={params.implode.enabled}
                onChange={(event) => updateParam("implode", { enabled: event.target.checked })}
              />
              Implode
              <span className="range-value">{params.implode.amount}</span>
            </label>
            <div className="control-body">
              <input
                type="range"
                min="-1"
                max="1"
                step="0.1"
                value={params.implode.amount}
                onChange={(event) => updateParam("implode", { amount: event.target.value })}
              />
            </div>
          </div>

          <div className={`control-group ${params.wave.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.wave.enabled}
                onChange={(event) => updateParam("wave", { enabled: event.target.checked })}
              />
              Wave
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div>
                  <span>Amplitude</span>
                  <input
                    type="range"
                    min="0"
                    max="50"
                    value={params.wave.amplitude}
                    onChange={(event) => updateParam("wave", { amplitude: event.target.value })}
                  />
                  <span className="range-value">{params.wave.amplitude}</span>
                </div>
                <div>
                  <span>Wavelength</span>
                  <input
                    type="range"
                    min="1"
                    max="200"
                    value={params.wave.wavelength}
                    onChange={(event) => updateParam("wave", { wavelength: event.target.value })}
                  />
                  <span className="range-value">{params.wave.wavelength}</span>
                </div>
              </div>
            </div>
          </div>

          <h3 className="control-title">Thresholding</h3>

          <div className={`control-group ${params.threshold.enabled ? "" : "is-collapsed"}`}>
            <label className="label-row">
              <input
                type="checkbox"
                checked={params.threshold.enabled}
                onChange={(event) => updateParam("threshold", { enabled: event.target.checked })}
              />
              Threshold
              <span className="range-value">{params.threshold.value}%</span>
            </label>
            <div className="control-body">
              <input
                type="range"
                min="0"
                max="100"
                value={params.threshold.value}
                onChange={(event) => updateParam("threshold", { value: event.target.value })}
              />
            </div>
          </div>

          <div className={`control-group ${params.blackThreshold.enabled ? "" : "is-collapsed"}`}>
            <label className="label-row">
              <input
                type="checkbox"
                checked={params.blackThreshold.enabled}
                onChange={(event) =>
                  updateParam("blackThreshold", { enabled: event.target.checked })
                }
              />
              Black threshold
              <span className="range-value">{params.blackThreshold.value}%</span>
            </label>
            <div className="control-body">
              <input
                type="range"
                min="0"
                max="100"
                value={params.blackThreshold.value}
                onChange={(event) => updateParam("blackThreshold", { value: event.target.value })}
              />
            </div>
          </div>

          <div className={`control-group ${params.whiteThreshold.enabled ? "" : "is-collapsed"}`}>
            <label className="label-row">
              <input
                type="checkbox"
                checked={params.whiteThreshold.enabled}
                onChange={(event) =>
                  updateParam("whiteThreshold", { enabled: event.target.checked })
                }
              />
              White threshold
              <span className="range-value">{params.whiteThreshold.value}%</span>
            </label>
            <div className="control-body">
              <input
                type="range"
                min="0"
                max="100"
                value={params.whiteThreshold.value}
                onChange={(event) => updateParam("whiteThreshold", { value: event.target.value })}
              />
            </div>
          </div>

          <div className={`control-group ${params.posterize.enabled ? "" : "is-collapsed"}`}>
            <label className="label-row">
              <input
                type="checkbox"
                checked={params.posterize.enabled}
                onChange={(event) => updateParam("posterize", { enabled: event.target.checked })}
              />
              Posterize
              <span className="range-value">{params.posterize.levels} levels</span>
            </label>
            <div className="control-body">
              <input
                type="range"
                min="2"
                max="16"
                value={params.posterize.levels}
                onChange={(event) => updateParam("posterize", { levels: event.target.value })}
              />
            </div>
          </div>

          <h3 className="control-title">Output</h3>

          <div className={`control-group ${params.compression.enabled ? "" : "is-collapsed"}`}>
            <label>
              <input
                type="checkbox"
                checked={params.compression.enabled}
                onChange={(event) =>
                  updateParam("compression", { enabled: event.target.checked })
                }
              />
              Compress image
            </label>
            <div className="control-body">
              <div className="range-stack">
                <div>
                  <span>Format</span>
                  <select
                    value={params.compression.format}
                    onChange={(event) =>
                      updateParam("compression", { format: event.target.value })
                    }
                  >
                    <option value="original">Original</option>
                    <option value="jpeg">JPEG</option>
                    <option value="png">PNG</option>
                    <option value="webp">WebP</option>
                  </select>
                </div>
                <div>
                  <span>Quality</span>
                  <input
                    type="range"
                    min="1"
                    max="100"
                    value={params.compression.quality}
                    onChange={(event) =>
                      updateParam("compression", { quality: event.target.value })
                    }
                  />
                  <span className="range-value">{params.compression.quality}</span>
                </div>
                <label>
                  <input
                    type="checkbox"
                    checked={params.compression.stripMetadata}
                    onChange={(event) =>
                      updateParam("compression", { stripMetadata: event.target.checked })
                    }
                  />
                  Strip metadata
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={params.compression.losslessOnly}
                    onChange={(event) =>
                      updateParam("compression", { losslessOnly: event.target.checked })
                    }
                  />
                  Lossless only
                </label>
              </div>
            </div>
          </div>
        </section>

        <section className="panel presets">
          <div className="panel-header">
            <h2>Saved presets</h2>
            <button
              type="button"
              className="secondary"
              onClick={handleSavePreset}
            >
              Save preset
            </button>
          </div>
          <input
            type="text"
            placeholder="Preset name"
            value={presetName}
            onChange={(event) => setPresetName(event.target.value)}
          />
          <div className="preset-list">
            {presets.length === 0 ? (
              <p className="empty">Save your first preset to reuse adjustments.</p>
            ) : (
              presets.map((preset) => (
                <div key={preset.id} className="preset-card">
                  <div>
                    <h3>{preset.name}</h3>
                    <p>{new Date(preset.createdAt).toLocaleDateString()}</p>
                  </div>
                  <div className="preset-actions">
                    <button type="button" onClick={() => applyPreset(preset)}>
                      Apply
                    </button>
                    <button
                      type="button"
                      className="ghost"
                      onClick={() => handleDeletePreset(preset.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
};

export default App;
