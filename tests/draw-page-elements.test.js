const test = require('node:test');
const assert = require('node:assert/strict');
const PDFLib = require('pdf-lib');
const pdfjs = require('pdfjs-dist/build/pdf.js');
const { assertDeepClose } = require('./helpers.js');

global.PDFLib = PDFLib;
global.PageElements = require('../js/page-elements.js');
const PDFOperations = require('../js/pdf-operations.js');

const PAGE_CASES = [
    { name: 'unrotated', size: [200, 300], rotation: 0 },
    { name: 'rotated 90', size: [200, 300], rotation: 90 },
    { name: 'rotated 180', size: [200, 300], rotation: 180 },
    { name: 'rotated 270', size: [200, 300], rotation: 270 },
    { name: 'rotated -90', size: [200, 300], rotation: -90 },
    { name: 'crop box offset', size: [400, 500], rotation: 0, cropBox: [50, 60, 200, 300] },
    { name: 'crop box offset rotated 90', size: [400, 500], rotation: 90, cropBox: [50, 60, 200, 300] },
    { name: 'CTM leaked by original content', size: [200, 300], rotation: 0, leakedCtm: [2, 0, 0, 2, 30, 40] },
];

async function buildSourcePdf() {
    const doc = await PDFLib.PDFDocument.create();
    for (const pageCase of PAGE_CASES) {
        const page = doc.addPage(pageCase.size);
        page.setRotation(PDFLib.degrees(pageCase.rotation));
        if (pageCase.cropBox) page.setCropBox(...pageCase.cropBox);
        if (pageCase.leakedCtm) page.pushOperators(PDFLib.concatTransformationMatrix(...pageCase.leakedCtm));
    }
    return doc.save();
}

function openWithPdfjs(bytes) {
    return pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
}

// Titik awal path pertama dalam koordinat layar, dihitung ulang dari operator list pdf.js.
async function firstPathPoint(page, viewport) {
    const { fnArray, argsArray } = await page.getOperatorList();
    const savedCtms = [];
    let ctm = [1, 0, 0, 1, 0, 0];
    for (let i = 0; i < fnArray.length; i++) {
        const args = argsArray[i];
        if (fnArray[i] === pdfjs.OPS.save) savedCtms.push(ctm);
        if (fnArray[i] === pdfjs.OPS.restore) ctm = savedCtms.pop();
        if (fnArray[i] === pdfjs.OPS.transform) ctm = pdfjs.Util.transform(ctm, args);
        if (fnArray[i] === pdfjs.OPS.constructPath) {
            const [x, y] = pdfjs.Util.applyTransform(args[1].slice(0, 2), ctm);
            return viewport.convertToViewportPoint(x, y);
        }
    }
    return null;
}

test('elements land where they were placed on the displayed page', async () => {
    const sourceBytes = await buildSourcePdf();
    const source = await openWithPdfjs(sourceBytes);

    const pageEdits = [];
    for (let i = 0; i < PAGE_CASES.length; i++) {
        const viewport = (await source.getPage(i + 1)).getViewport({ scale: 1 });
        pageEdits.push({
            pageIndex: i,
            view: { transform: viewport.transform, height: viewport.height },
            elements: [
                { type: 'text', x: 20, y: 30, text: 'Hi', fontSize: 12, color: '#000000' },
                { type: 'line', x: 40, y: 60, w: 50, h: 0, color: '#000000', strokeWidth: 1 },
            ],
        });
    }

    const pdfDoc = await PDFLib.PDFDocument.load(sourceBytes);
    await new PDFOperations().drawPageElements(pdfDoc, pageEdits);
    const result = await openWithPdfjs(await pdfDoc.save());

    for (let i = 0; i < PAGE_CASES.length; i++) {
        const name = PAGE_CASES[i].name;
        const page = await result.getPage(i + 1);
        const viewport = page.getViewport({ scale: 1 });
        const text = (await page.getTextContent()).items.find(item => item.str === 'Hi');
        assert.ok(text, `${name}: text was not drawn`);

        // Glyph tegak di layar: skala positif tanpa rotasi, baseline di (20, 30 + 12).
        assertDeepClose(pdfjs.Util.transform(viewport.transform, text.transform), [12, 0, 0, -12, 20, 42], `${name} text`);
        assertDeepClose(await firstPathPoint(page, viewport), [40, 60], `${name} line`);
    }
});
