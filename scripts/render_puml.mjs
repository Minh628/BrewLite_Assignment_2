import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import https from 'node:https';

/**
 * Bảng mã 64 ký tự chuẩn của PlantUML
 */
function encode6bit(b) {
  if (b < 10) return String.fromCharCode(48 + b);
  b -= 10;
  if (b < 26) return String.fromCharCode(65 + b);
  b -= 26;
  if (b < 26) return String.fromCharCode(97 + b);
  b -= 26;
  if (b === 0) return '-';
  if (b === 1) return '_';
  return '?';
}

function append3bytes(b1, b2, b3) {
  const c1 = b1 >> 2;
  const c2 = ((b1 & 0x3) << 4) | (b2 >> 4);
  const c3 = ((b2 & 0xf) << 2) | (b3 >> 6);
  const c4 = b3 & 0x3f;
  let r = '';
  r += encode6bit(c1 & 0x3f);
  r += encode6bit(c2 & 0x3f);
  r += encode6bit(c3 & 0x3f);
  r += encode6bit(c4 & 0x3f);
  return r;
}

function encode64(data) {
  let r = '';
  for (let i = 0; i < data.length; i += 3) {
    if (i + 2 === data.length) {
      r += append3bytes(data.charCodeAt(i), data.charCodeAt(i + 1), 0);
    } else if (i + 1 === data.length) {
      r += append3bytes(data.charCodeAt(i), 0, 0);
    } else {
      r += append3bytes(data.charCodeAt(i), data.charCodeAt(i + 1), data.charCodeAt(i + 2));
    }
  }
  return r;
}

/**
 * Mã hóa chuỗi PlantUML theo thuật toán chuẩn: UTF-8 -> DeflateRaw -> PlantUML 64-bit
 */
function encodePlantUML(puml) {
  const deflated = zlib
    .deflateRawSync(Buffer.from(puml, 'utf8'), { level: 9 })
    .toString('binary');
  return encode64(deflated);
}

/**
 * Gửi request tới server PlantUML chính thức để biên dịch ra SVG hoặc PNG
 */
function fetchPlantUml(format, encoded) {
  const url = `https://www.plantuml.com/plantuml/${format}/${encoded}`;
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        if (res.statusCode !== 200) {
          return reject(
            new Error(`PlantUML server (${format}) trả về HTTP status ${res.statusCode}`),
          );
        }
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks)));
      })
      .on('error', (err) => reject(err));
  });
}

async function renderPumlFile(pumlPath, outSvgPath, outPngPath) {
  const fileName = path.basename(pumlPath);
  console.log(`Đang biên dịch ${fileName} qua PlantUML (SVG + PNG)...`);
  const content = fs.readFileSync(pumlPath, 'utf8');
  const encoded = encodePlantUML(content);

  // Xuất đồng thời SVG (docs/diagrams) và PNG (Assigment 2/figures) để đảm bảo đồng bộ 1-1
  const [svgBuf, pngBuf] = await Promise.all([
    fetchPlantUml('svg', encoded),
    fetchPlantUml('png', encoded),
  ]);

  const svg = svgBuf.toString('utf8');
  if (svg.includes('bad URL') || svg.includes('An error has occured') || svg.includes('Syntax Error')) {
    throw new Error(`PlantUML trả về nội dung SVG lỗi cho file ${fileName}`);
  }

  // Kiểm tra magic bytes chuẩn của file PNG (89 50 4E 47)
  if (pngBuf.length < 8 || pngBuf[0] !== 0x89 || pngBuf[1] !== 0x50 || pngBuf[2] !== 0x4e || pngBuf[3] !== 0x47) {
    throw new Error(`PlantUML không trả về PNG hợp lệ cho file ${fileName}`);
  }

  fs.writeFileSync(outSvgPath, svg, 'utf8');
  console.log(`✓ Đã tạo SVG: ${outSvgPath} (${svg.length} bytes)`);

  if (outPngPath) {
    fs.mkdirSync(path.dirname(outPngPath), { recursive: true });
    fs.writeFileSync(outPngPath, pngBuf);
    console.log(`✓ Đã tạo PNG: ${outPngPath} (${pngBuf.length} bytes)`);
  }
}

async function main() {
  const diagramsDir = path.resolve('docs/diagrams');
  const figuresDir = path.resolve('Assigment 2/figures');
  const hasFiguresDir = fs.existsSync(figuresDir);

  const pumlFiles = fs
    .readdirSync(diagramsDir)
    .filter((f) => f.endsWith('.puml'))
    .sort();

  let failed = 0;
  for (const file of pumlFiles) {
    const pumlPath = path.join(diagramsDir, file);
    const outSvgPath = path.join(diagramsDir, file.replace(/\.puml$/, '.svg'));
    const outPngPath = hasFiguresDir
      ? path.join(figuresDir, file.replace(/\.puml$/, '.png'))
      : null;
    try {
      await renderPumlFile(pumlPath, outSvgPath, outPngPath);
    } catch (err) {
      failed += 1;
      console.error(`✗ Lỗi khi xử lý ${file}:`, err.message);
    }
  }

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main();
