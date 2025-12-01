#!/usr/bin/env node

/**
 * Generate PWA icons from SVG
 * 
 * This script generates the required PNG icons for PWA installation.
 * Run with: node scripts/generate-icons.mjs
 * 
 * Note: This requires sharp to be installed. Install it with:
 * bun add -d sharp
 */

import { createCanvas } from 'canvas';
import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const publicDir = join(__dirname, '..', 'public');

function generateIcon(size) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  
  // Draw background with rounded corners
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(0, 0, size, size);
  
  // Draw rounded rectangle
  const radius = size * 0.15;
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(size - radius, 0);
  ctx.quadraticCurveTo(size, 0, size, radius);
  ctx.lineTo(size, size - radius);
  ctx.quadraticCurveTo(size, size, size - radius, size);
  ctx.lineTo(radius, size);
  ctx.quadraticCurveTo(0, size, 0, size - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(0, 0, size, size);
  
  // Draw gift emoji (using text)
  ctx.font = `bold ${size * 0.55}px Arial`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'white';
  ctx.fillText('🎁', size / 2, size / 2);
  
  return canvas.toBuffer('image/png');
}

try {
  // Generate 192x192 icon
  const icon192 = generateIcon(192);
  writeFileSync(join(publicDir, 'pwa-192x192.png'), icon192);
  console.log('✓ Generated pwa-192x192.png');
  
  // Generate 512x512 icon
  const icon512 = generateIcon(512);
  writeFileSync(join(publicDir, 'pwa-512x512.png'), icon512);
  console.log('✓ Generated pwa-512x512.png');
  
  console.log('\n✅ All icons generated successfully!');
} catch (error) {
  if (error.code === 'MODULE_NOT_FOUND' && error.message.includes('canvas')) {
    console.error('\n❌ Error: The "canvas" package is required to generate icons.');
    console.error('Install it with: bun add -d canvas');
    console.error('\nAlternatively, use the HTML generator:');
    console.error('Open public/generate-icons.html in your browser to generate icons manually.');
    process.exit(1);
  }
  throw error;
}

