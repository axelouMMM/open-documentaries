// Generates favicon, apple-touch-icon and social preview image from the logo.
// Run once after changing the logo: `node scripts/make-icons.mjs`
import sharp from 'sharp';

const logo = 'src/assets/logo.png';
const bg = { r: 0xd4, g: 0xd0, b: 0xc8, alpha: 1 };

await sharp(logo).resize(32, 32, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile('public/favicon-32.png');
await sharp(logo).resize(180, 180, { fit: 'contain', background: bg }).flatten({ background: bg }).png().toFile('public/apple-touch-icon.png');
const tux = await sharp(logo).resize({ height: 420 }).png().toBuffer();
await sharp({ create: { width: 1200, height: 630, channels: 4, background: bg } })
  .composite([{ input: tux, gravity: 'center' }])
  .png()
  .toFile('public/og-image.png');
console.log('icons written to public/');
