const test = require('node:test');
const assert = require('node:assert/strict');
const { PDFDocument, PageSizes } = require('pdf-lib');
const { buildPDF, validateBlocks } = require('../utils/documentos');

test('CAM-033 divide una celda superior a una página sin recursión ni pérdida del formato A4', async () => {
  const bloques = validateBlocks([{tipo:'tabla',filas:[['a'+'\n'.repeat(130)+'b'],['Otra fila']]}]);
  const file = await buildPDF({titulo:'Informe sintético',bloques,firma:'Espacio para firma'});
  const pages = (await PDFDocument.load(file)).getPages();
  assert.ok(pages.length >= 3 && pages.length <= 5);
  for (const page of pages) {
    assert.deepEqual([page.getWidth(),page.getHeight()], PageSizes.A4);
  }
});
