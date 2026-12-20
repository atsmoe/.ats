const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

// Keep intrinsic dimensions and width descriptors in step with the actual artwork.
module.exports = async function () {
  const directory = path.resolve(__dirname, '../assets/images/observatory');
  const originals = (await fs.readdir(directory)).filter(file => /^[a-z]+\.webp$/.test(file));
  const images = await Promise.all(originals.map(async file => {
    const { width, height } = await sharp(path.join(directory, file)).metadata();
    return [path.basename(file, '.webp'), { width, height }];
  }));
  return Object.fromEntries(images);
};
