const { PDFDocument, StandardFonts, PageSizes, rgb } = require('pdf-lib');
const fs = require('node:fs/promises');
const path = require('node:path');
const { OperationError } = require('./operaciones');

const tipos = ['titulo', 'subtitulo', 'parrafo', 'negrita', 'cursiva', 'lista', 'tabla', 'salto'];
const normalize = (value, max) => String(value ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max);

function validateBlocks(blocks = []) {
  if (!Array.isArray(blocks) || blocks.length > 150) throw new OperationError(400, 'El informe admite hasta 150 bloques.');
  return blocks.map((block) => {
    if (!block || !tipos.includes(block.tipo)) throw new OperationError(400, 'Tipo de bloque inválido.');
    if (block.tipo === 'salto') return { tipo: 'salto' };
    if (block.tipo === 'lista') {
      if (!Array.isArray(block.items) || block.items.length > 70) throw new OperationError(400, 'Lista inválida.');
      return { tipo: 'lista', items: block.items.map((item) => normalize(item, 600)).filter(Boolean) };
    }
    if (block.tipo === 'tabla') {
      if (!Array.isArray(block.filas) || block.filas.length > 40 || block.filas.some((row) => !Array.isArray(row) || row.length < 1 || row.length > 10)) {
        throw new OperationError(400, 'La tabla admite hasta 40 filas y 10 columnas.');
      }
      return { tipo: 'tabla', filas: block.filas.map((row) => row.map((cell) => normalize(cell, 140))) };
    }
    if (typeof block.texto !== 'string' || block.texto.length > 4000) throw new OperationError(400,'Dividí el texto en bloques de hasta 4000 caracteres.');
    return { tipo: block.tipo, texto: normalize(block.texto, 4000) };
  });
}

function fontSafe(text, font) {
  return Array.from(text, (char) => {
    try { font.encodeText(char); return char; } catch (_error) { return '?'; }
  }).join('');
}

function wrap(text, font, size, width) {
  return String(text).split('\n').flatMap((paragraph) => {
    const lines = [];
    let line = '';
    for (const word of fontSafe(paragraph, font).split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) { line = candidate; continue; }
      if (line) lines.push(line);
      line = '';
      for (const char of word) {
        if (font.widthOfTextAtSize(line + char, size) > width) { lines.push(line); line = ''; }
        line += char;
      }
    }
    return [...lines, line];
  });
}

async function buildPDF({ titulo, detalles = [], bloques, horizontal = false, pie, fechaDocumento, firma }) {
  const doc = await PDFDocument.create();
  if (fechaDocumento) { doc.setCreationDate(new Date(fechaDocumento)); doc.setModificationDate(new Date(fechaDocumento)); }
  const logoPath = process.env.DOCUMENTOS_LOGO || path.resolve(__dirname, '../assets/logo-institucional.png');
  const logo = await doc.embedPng(await fs.readFile(logoPath));
  const logoSize = logo.scaleToFit(112, 32);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);
  const size = horizontal ? [...PageSizes.A4].reverse() : PageSizes.A4;
  const margin = 44;
  const width = size[0] - margin * 2;
  let page;
  let y;
  function addPage() {
    page = doc.addPage(size);
    page.drawImage(logo, { x: margin, y: size[1] - 51, ...logoSize });
    page.drawText(fontSafe(normalize(process.env.DOCUMENTOS_EMISOR || 'Cuidarte', 60), bold), { x: margin + logoSize.width + 12, y: size[1] - 42, size: 11, font: bold, color: rgb(.11, .29, .45) });
    page.drawLine({ start: { x: margin, y: size[1] - 55 }, end: { x: size[0] - margin, y: size[1] - 55 }, color: rgb(.02, .50, .46), thickness: 1.5 });
    y = size[1] - 77;
  }
  function draw(text, typeface = font, points = 10, reserve = 0) {
    const lines = wrap(text, typeface, points, width);
    for (const [index,line] of lines.entries()) {
      const remaining = lines.length - index;
      const keepTogether = reserve && remaining <= 4 && y < 62 + remaining * (points + 5) + reserve;
      if (y < 58 || keepTogether) addPage();
      page.drawText(line, { x: margin, y, size: points, font: typeface, color:typeface===bold ? rgb(.08,.23,.35):rgb(.14,.20,.27) });
      y -= points + 5;
    }
    y -= 4;
  }
  function table(rows, reserve) {
    const columns = Math.max(1, ...rows.map(row => row.length));
    const cellWidth = width / columns;
    const fullHeight = size[1] - 77 - 56;
    const layout = rows.map((row, index) => {
      const style = index === 0 ? bold : font;
      const cells = row.map(cell => wrap(cell, style, 8, cellWidth - 8));
      const count = Math.max(1, ...cells.map(cell => cell.length));
      return { style, cells, count, height: count * 10 + 8 };
    });
    function paint(row, start, count) {
      const height = count * 10 + 8;
      page.drawRectangle({ x: margin, y: y - height + 6, width, height,
        color: row.style === bold ? rgb(.92, .95, .97) : rgb(.99, .99, .99),
        borderColor: rgb(.82, .85, .88), borderWidth: .5 });
      row.cells.forEach((lines, column) => lines.slice(start, start + count).forEach((line, lineIndex) => {
        page.drawText(line, { x: margin + column * cellWidth + 4, y: y - lineIndex * 10 - 4, size: 8, font: row.style });
      }));
      y -= height;
    }
    for (const [index, row] of layout.entries()) {
      const header = layout[0];
      const keep = index === layout.length-1 ? reserve + 10 : 0;
      const needed = row.height + keep;
      if (y - 56 < needed && y < size[1] - 77) {
        addPage();
        if (index && header.height + needed <= fullHeight) paint(header, 0, header.count);
      }
      // Break inside a row only if that single row exceeds an entire printable page.
      for (let start = 0; start < row.count;) {
        const available = Math.floor((y - 56 - 8) / 10);
        const count = Math.min(row.count - start, available);
        if (count <= 0) { addPage(); continue; }
        paint(row, start, count);
        start += count;
      }
    }
    y -= 8;
  }

  addPage();
  draw(titulo, bold, 17);
  detalles.forEach((detail) => draw(detail));
  for (const [index, block] of bloques.entries()) {
    const reserve = firma && index === bloques.length-1 ? 60 : 0;
    if (block.tipo === 'salto') addPage();
    else if (block.tipo === 'lista') block.items.forEach((item,i) => draw('• '+item, font, 10, i === block.items.length-1 ? reserve : 0));
    else if (block.tipo === 'tabla') table(block.filas, reserve);
    else if (block.tipo === 'titulo') draw(block.texto, bold, 15, reserve || 26);
    else if (block.tipo === 'subtitulo') draw(block.texto, bold, 12, reserve || 26);
    else if (block.tipo === 'negrita') draw(block.texto, bold, 10, reserve);
    else if (block.tipo === 'cursiva') draw(block.texto, italic, 10, reserve);
    else draw(block.texto, font, 10, reserve);
  }
  if (firma) {
    if (y < 118) addPage();
    y -= 34;
    page.drawLine({start:{x:margin,y},end:{x:margin+164,y},thickness:.75,color:rgb(.16,.29,.37)});
    y -= 15;
    draw(firma, font, 10);
  }
  const pages = doc.getPages();
  const footer = normalize(pie || process.env.DOCUMENTOS_PIE, 100);
  pages.forEach((item, index) => {
    item.drawText(`${index + 1} / ${pages.length}`, { x: size[0] - margin - 36, y: 34, size: 9, font });
    if (footer) item.drawText(fontSafe(footer, font), { x: margin, y: 34, size: 8, font });
  });
  return Buffer.from(await doc.save());
}

async function buildExcel({ titulo, columnas, filas, totales }) {
  const { default: writeExcelFile } = await import('write-excel-file/node');
  const header = columnas.map(({ header }) => ({ value: header, fontWeight: 'bold', color: '#ffffff', backgroundColor: '#1d4a74' }));
  const row = (values) => columnas.map(({ key, format }) => {
    const value = values[key];
    if (value === null || value === undefined) return null;
    if (value instanceof Date) return { value, type: Date, format };
    if (typeof value === 'number') return { value, type: Number, format };
    return { value: normalize(value, 500), type: String, format: '@' };
  });
  const data = [header, ...filas.map(row)];
  if (totales) data.push(row(totales));
  return writeExcelFile(data, { sheet: titulo.slice(0, 31), columns: columnas.map(({ width }) => ({ width })), stickyRows: 1 }).toBuffer();
}

module.exports = { validateBlocks, buildPDF, buildExcel, normalize };
