const { execFile } = require("child_process");

const clamp = (value, min, max, fallback) => {
  const parsed = Number(value);
  if (Number.isNaN(parsed)) {
    return fallback;
  }
  return Math.min(Math.max(parsed, min), max);
};

const buildArgs = (inputPath, outputPath, params = {}) => {
  const args = [inputPath];

  if (params.crop && params.crop.enabled) {
    const width = clamp(params.crop.width, 1, 8000, 800);
    const height = clamp(params.crop.height, 1, 8000, 800);
    const x = clamp(params.crop.x, 0, 8000, 0);
    const y = clamp(params.crop.y, 0, 8000, 0);
    args.push("-crop", `${width}x${height}+${x}+${y}`, "+repage");
  }

  if (params.trim && params.trim.enabled) {
    const fuzz = clamp(params.trim.fuzz, 0, 30, 5);
    args.push("-fuzz", `${fuzz}%`, "-trim", "+repage");
  }

  if (params.resize && params.resize.enabled) {
    const width = clamp(params.resize.width, 64, 4000, 1024);
    const height = clamp(params.resize.height, 64, 4000, 1024);
    args.push("-resize", `${width}x${height}`);
  }

  if (params.rotate && params.rotate.enabled) {
    const degrees = clamp(params.rotate.degrees, -360, 360, 0);
    args.push("-background", "none", "-rotate", `${degrees}`);
  }

  if (params.flip && params.flip.enabled) {
    args.push("-flip");
  }

  if (params.flop && params.flop.enabled) {
    args.push("-flop");
  }

  if (params.extent && params.extent.enabled) {
    const width = clamp(params.extent.width, 1, 8000, 1200);
    const height = clamp(params.extent.height, 1, 8000, 1200);
    const color = String(params.extent.color || "#ffffff");
    const allowedGravity = [
      "Center",
      "North",
      "South",
      "East",
      "West",
      "NorthEast",
      "NorthWest",
      "SouthEast",
      "SouthWest"
    ];
    const gravity = allowedGravity.includes(params.extent.gravity)
      ? params.extent.gravity
      : "Center";
    args.push("-background", color, "-gravity", gravity, "-extent", `${width}x${height}`);
  }

  if (params.border && params.border.enabled) {
    const size = clamp(params.border.size, 0, 200, 12);
    const color = String(params.border.color || "#dfdfdf");
    args.push("-bordercolor", color, "-border", `${size}x${size}`);
  }

  if (params.swirl && params.swirl.enabled) {
    const degrees = clamp(params.swirl.degrees, -360, 360, 90);
    args.push("-swirl", `${degrees}`);
  }

  if (params.implode && params.implode.enabled) {
    const amount = clamp(params.implode.amount, -1, 1, 0.5);
    args.push("-implode", `${amount}`);
  }

  if (params.wave && params.wave.enabled) {
    const amplitude = clamp(params.wave.amplitude, 0, 50, 5);
    const wavelength = clamp(params.wave.wavelength, 1, 200, 50);
    args.push("-wave", `${amplitude}x${wavelength}`);
  }

  if (params.grayscale && params.grayscale.enabled) {
    args.push("-colorspace", "Gray");
  }

  if (params.negate && params.negate.enabled) {
    args.push("-negate");
  }

  if (params.gamma && params.gamma.enabled) {
    const gamma = clamp(params.gamma.value, 0.1, 3, 1);
    args.push("-gamma", `${gamma}`);
  }

  if (params.modulate && params.modulate.enabled) {
    const brightness = clamp(params.modulate.brightness, 0, 200, 100);
    const saturation = clamp(params.modulate.saturation, 0, 200, 100);
    const hue = clamp(params.modulate.hue, 0, 200, 100);
    args.push("-modulate", `${brightness},${saturation},${hue}`);
  }

  if (params.colorize && params.colorize.enabled) {
    const color = String(params.colorize.color || "#ff6b35");
    const amount = clamp(params.colorize.amount, 0, 100, 30);
    args.push("-fill", color, "-colorize", `${amount}%`);
  }

  if (params.sepia && params.sepia.enabled) {
    const threshold = clamp(params.sepia.threshold, 0, 100, 80);
    args.push("-sepia-tone", `${threshold}%`);
  }

  if (params.solarize && params.solarize.enabled) {
    const threshold = clamp(params.solarize.threshold, 0, 100, 50);
    args.push("-solarize", `${threshold}%`);
  }

  if (params.blur && params.blur.enabled) {
    const radius = clamp(params.blur.radius, 0, 20, 0);
    const sigma = clamp(params.blur.sigma, 0, 20, 2);
    args.push("-blur", `${radius}x${sigma}`);
  }

  if (params.gaussianBlur && params.gaussianBlur.enabled) {
    const radius = clamp(params.gaussianBlur.radius, 0, 20, 0);
    const sigma = clamp(params.gaussianBlur.sigma, 0, 20, 1);
    args.push("-gaussian-blur", `${radius}x${sigma}`);
  }

  if (params.sharpen && params.sharpen.enabled) {
    const radius = clamp(params.sharpen.radius, 0, 20, 0);
    const sigma = clamp(params.sharpen.sigma, 0, 20, 1);
    args.push("-sharpen", `${radius}x${sigma}`);
  }

  if (params.unsharp && params.unsharp.enabled) {
    const radius = clamp(params.unsharp.radius, 0, 20, 0);
    const sigma = clamp(params.unsharp.sigma, 0, 20, 1);
    const gain = clamp(params.unsharp.gain, 0, 3, 1);
    const threshold = clamp(params.unsharp.threshold, 0, 0.5, 0.05);
    args.push("-unsharp", `${radius}x${sigma}+${gain}+${threshold}`);
  }

  if (params.motionBlur && params.motionBlur.enabled) {
    const radius = clamp(params.motionBlur.radius, 0, 40, 0);
    const sigma = clamp(params.motionBlur.sigma, 0, 40, 1);
    const angle = clamp(params.motionBlur.angle, -180, 180, 0);
    args.push("-motion-blur", `${radius}x${sigma}+${angle}`);
  }

  if (params.selectiveBlur && params.selectiveBlur.enabled) {
    const radius = clamp(params.selectiveBlur.radius, 0, 20, 0);
    const sigma = clamp(params.selectiveBlur.sigma, 0, 20, 1);
    const threshold = clamp(params.selectiveBlur.threshold, 0, 50, 5);
    args.push("-selective-blur", `${radius}x${sigma}+${threshold}%`);
  }

  if (params.noise && params.noise.enabled) {
    const amount = clamp(params.noise.amount, 0, 5, 1);
    const allowedTypes = ["Gaussian", "Uniform", "Impulse", "Laplacian", "Poisson", "Random"];
    const candidate = String(params.noise.type || "Gaussian");
    const type = allowedTypes.includes(candidate) ? candidate : "Gaussian";
    args.push("-attenuate", `${amount}`, "+noise", type);
  }

  if (params.despeckle && params.despeckle.enabled) {
    args.push("-despeckle");
  }

  if (params.waveletDenoise && params.waveletDenoise.enabled) {
    const threshold = clamp(params.waveletDenoise.threshold, 0, 100, 5);
    const softness = clamp(params.waveletDenoise.softness, 0, 1, 0.2);
    args.push("-wavelet-denoise", `${threshold}%x${softness}`);
  }

  if (params.reduceNoise && params.reduceNoise.enabled) {
    const radius = clamp(params.reduceNoise.radius, 0, 10, 3);
    args.push("-noise", `${radius}`);
  }

  if (params.median && params.median.enabled) {
    const radius = clamp(params.median.radius, 0, 10, 3);
    args.push("-median", `${radius}`);
  }

  if (params.kuwahara && params.kuwahara.enabled) {
    const radius = clamp(params.kuwahara.radius, 1, 10, 3);
    const sigma = clamp(params.kuwahara.sigma, 0, 10, Math.max(radius - 0.5, 0));
    args.push("-kuwahara", `${radius}x${sigma}`);
  }

  if (params.bilateralBlur && params.bilateralBlur.enabled) {
    const width = clamp(params.bilateralBlur.width, 1, 50, 9);
    const height = clamp(params.bilateralBlur.height, 1, 50, 9);
    const intensity = clamp(params.bilateralBlur.intensity, 0, 10, 2);
    const spatial = clamp(params.bilateralBlur.spatial, 0, 10, 2);
    args.push("-bilateral-blur", `${width}x${height}+${intensity}+${spatial}`);
  }

  if (params.meanShift && params.meanShift.enabled) {
    const width = clamp(params.meanShift.width, 1, 30, 7);
    const height = clamp(params.meanShift.height, 1, 30, 7);
    const distance = clamp(params.meanShift.distance, 0, 100, 10);
    args.push("-mean-shift", `${width}x${height}+${distance}%`);
  }

  if (params.adaptiveBlur && params.adaptiveBlur.enabled) {
    const radius = clamp(params.adaptiveBlur.radius, 0, 10, 3);
    const sigma = clamp(params.adaptiveBlur.sigma, 0, 10, 1);
    args.push("-adaptive-blur", `${radius}x${sigma}`);
  }

  const brightnessEnabled = params.brightness && params.brightness.enabled;
  const contrastEnabled = params.contrast && params.contrast.enabled;
  if (brightnessEnabled || contrastEnabled) {
    const brightness = clamp(params.brightness?.value, -100, 100, 0);
    const contrast = clamp(params.contrast?.value, -100, 100, 0);
    args.push("-brightness-contrast", `${brightness}x${contrast}`);
  }

  if (params.threshold && params.threshold.enabled) {
    const value = clamp(params.threshold.value, 0, 100, 50);
    args.push("-threshold", `${value}%`);
  }

  if (params.blackThreshold && params.blackThreshold.enabled) {
    const value = clamp(params.blackThreshold.value, 0, 100, 10);
    args.push("-black-threshold", `${value}%`);
  }

  if (params.whiteThreshold && params.whiteThreshold.enabled) {
    const value = clamp(params.whiteThreshold.value, 0, 100, 90);
    args.push("-white-threshold", `${value}%`);
  }

  if (params.posterize && params.posterize.enabled) {
    const levels = clamp(params.posterize.levels, 2, 64, 4);
    args.push("-posterize", `${levels}`);
  }

  if (params.compression && params.compression.enabled) {
    const quality = clamp(params.compression.quality, 1, 100, 85);
    const stripMetadata = Boolean(params.compression.stripMetadata);
    const losslessOnly = Boolean(params.compression.losslessOnly);
    const format = String(params.compression.format || "original").toLowerCase();
    const outputFormat = losslessOnly && (format === "jpeg" || format === "jpg")
      ? "png"
      : format;

    if (stripMetadata) {
      args.push("-strip");
    }

    if (losslessOnly && outputFormat === "webp") {
      args.push("-define", "webp:lossless=true");
    }

    args.push("-quality", `${quality}`);
  }

  args.push(outputPath);
  return args;
};

const processImage = (inputPath, outputPath, params) =>
  new Promise((resolve, reject) => {
    const args = buildArgs(inputPath, outputPath, params);
    execFile("convert", args, { timeout: 15000 }, (err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });

module.exports = { processImage };
