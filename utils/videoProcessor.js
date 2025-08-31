const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');

// Process video: trim to 60 seconds and generate thumbnail
const processVideo = (inputPath, outputDir) => {
  return new Promise((resolve, reject) => {
    const filename = path.basename(inputPath, path.extname(inputPath));
    const outputPath = path.join(outputDir, `processed-${filename}.mp4`);
    const thumbnailPath = path.join(outputDir, `thumb-${filename}.jpg`);

    // Ensure output directory exists
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    ffmpeg(inputPath)
      .duration(60) // Limit to 60 seconds
      .videoCodec('libx264')
      .audioCodec('aac')
      .size('1280x720') // HD resolution
      .autopad()
      .output(outputPath)
      .on('end', () => {
        // Generate thumbnail
        ffmpeg(outputPath)
          .screenshots({
            timestamps: ['00:00:02'],
            filename: `thumb-${filename}.jpg`,
            folder: outputDir,
            size: '640x360'
          })
          .on('end', () => {
            // Get video metadata
            ffmpeg.ffprobe(outputPath, (err, metadata) => {
              if (err) {
                return reject(err);
              }

              const duration = metadata.format.duration;
              const size = metadata.format.size;

              resolve({
                processedVideoPath: outputPath,
                thumbnailPath: thumbnailPath,
                duration: duration,
                size: size,
                originalPath: inputPath
              });
            });
          })
          .on('error', reject);
      })
      .on('error', reject)
      .run();
  });
};

// Get video metadata without processing
const getVideoMetadata = (videoPath) => {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(videoPath, (err, metadata) => {
      if (err) {
        return reject(err);
      }

      resolve({
        duration: metadata.format.duration,
        size: metadata.format.size,
        format: metadata.format.format_name,
        bitrate: metadata.format.bit_rate
      });
    });
  });
};

// Generate thumbnail for existing video
const generateThumbnail = (videoPath, outputDir, timestamp = '00:00:02') => {
  return new Promise((resolve, reject) => {
    const filename = path.basename(videoPath, path.extname(videoPath));
    const thumbnailPath = path.join(outputDir, `thumb-${filename}.jpg`);

    ffmpeg(videoPath)
      .screenshots({
        timestamps: [timestamp],
        filename: `thumb-${filename}.jpg`,
        folder: outputDir,
        size: '640x360'
      })
      .on('end', () => {
        resolve(thumbnailPath);
      })
      .on('error', reject);
  });
};

// Clean up temporary files
const cleanupFiles = (filePaths) => {
  filePaths.forEach(filePath => {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  });
};

module.exports = {
  processVideo,
  getVideoMetadata,
  generateThumbnail,
  cleanupFiles
};
