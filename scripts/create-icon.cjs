const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const pngToIco = require('png-to-ico');

(async () => {
  const root = path.resolve(__dirname, '..');
  const svgPath = path.join(root, 'build', 'icon.svg');
  const pngPath = path.join(root, 'build', 'icon.png');
  const icoPath = path.join(root, 'build', 'icon.ico');
  const svg = fs.readFileSync(svgPath);
  await sharp(svg).resize(256, 256).png().toFile(pngPath);
  const ico = await pngToIco(pngPath);
  fs.writeFileSync(icoPath, ico);
  console.log('Generated Terra Verde Windows icon:', icoPath);
})().catch(error => {
  console.error('Could not generate Windows icon:', error);
  process.exit(1);
});
