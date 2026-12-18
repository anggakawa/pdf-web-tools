class PDFOperations {
    constructor() {
        this.pdfDoc = null;
        this.pages = [];
    }

    // Convert image to PDF page
    async convertImageToPDF(imageFile) {
        try {
            // Read image as data URL
            const imageBytes = await this.readFileAsArrayBuffer(imageFile);
            
            // Create a new PDF document
            const pdfDoc = await PDFLib.PDFDocument.create();
            
            // Embed the image
            let image;
            if (imageFile.type === 'image/jpeg' || imageFile.type === 'image/jpg') {
                image = await pdfDoc.embedJpg(imageBytes);
            } else if (imageFile.type === 'image/png') {
                image = await pdfDoc.embedPng(imageBytes);
            } else {
                // For other formats, convert using canvas
                image = await this.convertImageViaCanvas(imageFile, pdfDoc);
            }

            // Get image dimensions
            const { width, height } = image.scale(1);
            
            // Create a page with the same dimensions as the image
            const page = pdfDoc.addPage([width, height]);
            
            // Draw the image on the page
            page.drawImage(image, {
                x: 0,
                y: 0,
                width: width,
                height: height
            });

            return pdfDoc;
        } catch (error) {
            console.error('Error converting image to PDF:', error);
            throw new Error(`Failed to convert image ${imageFile.name} to PDF: ${error.message}`);
        }
    }

    // Convert image using canvas (for unsupported formats)
    async convertImageViaCanvas(imageFile, pdfDoc) {
        return new Promise((resolve, reject) => {
            const objectUrl = URL.createObjectURL(imageFile);
            const img = new Image();

            img.onload = async () => {
                try {
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    canvas.width = img.width;
                    canvas.height = img.height;
                    ctx.drawImage(img, 0, 0);

                    const dataUrl = canvas.toDataURL('image/png');
                    const base64Data = dataUrl.split(',')[1];
                    const binaryData = atob(base64Data);
                    const bytes = new Uint8Array(binaryData.length);
                    for (let i = 0; i < binaryData.length; i++) {
                        bytes[i] = binaryData.charCodeAt(i);
                    }

                    const image = await pdfDoc.embedPng(bytes);
                    resolve(image);
                } catch (error) {
                    reject(error);
                } finally {
                    URL.revokeObjectURL(objectUrl);
                }
            };

            img.onerror = () => {
                URL.revokeObjectURL(objectUrl);
                reject(new Error('Failed to load image'));
            };

            img.src = objectUrl;
        });
    }

    // Read file as array buffer
    readFileAsArrayBuffer(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = (e) => reject(new Error('Failed to read file'));
            reader.readAsArrayBuffer(file);
        });
    }

    // Load PDF document
    async loadPDFDocument(pdfFile) {
        try {
            const pdfBytes = await this.readFileAsArrayBuffer(pdfFile);
            const pdfDoc = await PDFLib.PDFDocument.load(pdfBytes);
            return pdfDoc;
        } catch (error) {
            console.error('Error loading PDF document:', error);
            throw new Error(`Failed to load PDF ${pdfFile.name}: ${error.message}`);
        }
    }

    // Merge multiple PDFs and images
    async mergeFiles(files, progressCallback) {
        try {
            // Create a new PDF document for the merge
            const mergedPdf = await PDFLib.PDFDocument.create();
            
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                
                // Update progress
                if (progressCallback) {
                    progressCallback(i / files.length, `Processing ${file.name}...`);
                }

                if (file.fileType === 'pdf') {
                    // Load and copy PDF pages
                    const sourcePdf = await this.loadPDFDocument(file.file);
                    const pages = await mergedPdf.copyPages(sourcePdf, sourcePdf.getPageIndices());
                    
                    // Add all pages to merged document
                    pages.forEach(page => mergedPdf.addPage(page));
                    
                } else if (file.fileType === 'image') {
                    // Convert image to PDF and add as page
                    const imagePdf = await this.convertImageToPDF(file.file);
                    const pages = await mergedPdf.copyPages(imagePdf, imagePdf.getPageIndices());
                    
                    // Add the image page to merged document
                    pages.forEach(page => mergedPdf.addPage(page));
                }
            }

            // Final progress update
            if (progressCallback) {
                progressCallback(1, 'Finalizing merged PDF...');
            }

            // Save the merged PDF
            const mergedPdfBytes = await mergedPdf.save();
            return mergedPdfBytes;
            
        } catch (error) {
            console.error('Error merging files:', error);
            throw new Error(`Failed to merge files: ${error.message}`);
        }
    }

    // Apply organize operations: reorder, rotate, and delete pages
    // operations: [{ originalIndex: number, rotation: number (0|90|180|270), deleted: boolean }]
    async applyPageOps(pdfFile, operations, progressCallback) {
        try {
            const keptOps = operations.filter(op => !op.deleted);
            if (keptOps.length === 0) {
                throw new Error('At least one page must remain');
            }

            const sourcePdf = await this.loadPDFDocument(pdfFile);
            const newPdf = await PDFLib.PDFDocument.create();

            if (progressCallback) {
                progressCallback(0.2, 'Copying pages...');
            }

            const sourceIndices = keptOps.map(op => op.originalIndex);
            const copiedPages = await newPdf.copyPages(sourcePdf, sourceIndices);

            if (progressCallback) {
                progressCallback(0.6, 'Applying rotations...');
            }

            copiedPages.forEach((page, i) => {
                const rotation = keptOps[i].rotation || 0;
                if (rotation) {
                    const currentAngle = page.getRotation().angle || 0;
                    const combinedAngle = (currentAngle + rotation) % 360;
                    page.setRotation(PDFLib.degrees(combinedAngle));
                }
                newPdf.addPage(page);
            });

            if (progressCallback) {
                progressCallback(0.9, 'Finalizing PDF...');
            }

            return await newPdf.save();
        } catch (error) {
            console.error('Error applying page operations:', error);
            throw new Error(`Failed to apply changes: ${error.message}`);
        }
    }

    // Add text watermark to every page
    // options: { text: string, position: 'diagonal'|'top'|'bottom', opacity: number }
    async addTextWatermark(pdfFile, options, progressCallback) {
        try {
            if (!options.text || !options.text.trim()) {
                throw new Error('Watermark text cannot be empty');
            }

            const pdfDoc = await this.loadPDFDocument(pdfFile);
            const { rgb, degrees, StandardFonts } = PDFLib;
            const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
            const color = rgb(0.5, 0.5, 0.5);
            const text = options.text.trim();
            const opacity = options.opacity;

            const pages = pdfDoc.getPages();
            pages.forEach((page, i) => {
                if (progressCallback && i % 5 === 0) {
                    progressCallback(i / pages.length, `Watermarking page ${i + 1}...`);
                }

                const { width, height } = page.getSize();

                if (options.position === 'diagonal') {
                    const fontSize = Math.min(width, height) * 0.12;
                    const textWidth = font.widthOfTextAtSize(text, fontSize);
                    const angleRad = Math.PI / 4;
                    const x = width / 2 - (textWidth / 2) * Math.cos(angleRad);
                    const y = height / 2 - (textWidth / 2) * Math.sin(angleRad);
                    page.drawText(text, {
                        x, y,
                        size: fontSize,
                        font,
                        color,
                        opacity,
                        rotate: degrees(45),
                    });
                } else {
                    const fontSize = 40;
                    const textWidth = font.widthOfTextAtSize(text, fontSize);
                    const x = width / 2 - textWidth / 2;
                    const y = options.position === 'top' ? height - fontSize - 40 : 40;
                    page.drawText(text, {
                        x, y,
                        size: fontSize,
                        font,
                        color,
                        opacity,
                    });
                }
            });

            if (progressCallback) {
                progressCallback(1, 'Saving PDF...');
            }

            return await pdfDoc.save();
        } catch (error) {
            console.error('Error adding watermark:', error);
            throw new Error(`Failed to add watermark: ${error.message}`);
        }
    }

    // Add page numbers to every page
    // options: { position, format, startNumber }
    async addPageNumbers(pdfFile, options, progressCallback) {
        try {
            const pdfDoc = await this.loadPDFDocument(pdfFile);
            const { rgb, StandardFonts } = PDFLib;
            const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
            const color = rgb(0, 0, 0);
            const fontSize = 12;
            const margin = 30;

            const pages = pdfDoc.getPages();
            const total = pages.length;
            const startNumber = Math.max(1, parseInt(options.startNumber, 10) || 1);
            const [vPos, hPos] = (options.position || 'bottom-center').split('-');

            pages.forEach((page, i) => {
                if (progressCallback && i % 5 === 0) {
                    progressCallback(i / total, `Numbering page ${i + 1}...`);
                }

                const pageNum = startNumber + i;
                const text = this.formatPageNumber(options.format, pageNum, total);

                const { width, height } = page.getSize();
                const textWidth = font.widthOfTextAtSize(text, fontSize);

                let x;
                if (hPos === 'left') {
                    x = margin;
                } else if (hPos === 'right') {
                    x = width - margin - textWidth;
                } else {
                    x = width / 2 - textWidth / 2;
                }

                const y = vPos === 'top' ? height - margin - fontSize : margin;

                page.drawText(text, { x, y, size: fontSize, font, color });
            });

            if (progressCallback) {
                progressCallback(1, 'Saving PDF...');
            }

            return await pdfDoc.save();
        } catch (error) {
            console.error('Error adding page numbers:', error);
            throw new Error(`Failed to add page numbers: ${error.message}`);
        }
    }

    formatPageNumber(format, pageNum, total) {
        switch (format) {
            case 'slash':
                return `${pageNum} / ${total}`;
            case 'page':
                return `Page ${pageNum}`;
            case 'of':
                return `Page ${pageNum} of ${total}`;
            default:
                return String(pageNum);
        }
    }

    // Add elements from the edit & sign tool (signature blocks, text, drawings) to the PDF
    async addPageElements(pdfFile, pageEdits, progressCallback) {
        try {
            const pdfDoc = await this.loadPDFDocument(pdfFile);
            await this.drawPageElements(pdfDoc, pageEdits, progressCallback);

            if (progressCallback) {
                progressCallback(1, 'Saving PDF...');
            }

            return await pdfDoc.save();
        } catch (error) {
            console.error('Error adding page elements:', error);
            throw new Error(`Failed to save edits: ${error.message}`);
        }
    }

    // Draw editor elements onto their pages.
    // pageEdits: [{ pageIndex, view: { transform, height }, elements }]
    // view adalah viewport pdf.js skala 1 dari halaman itu, jadi posisinya sama persis dengan yang tampil di editor.
    async drawPageElements(pdfDoc, pageEdits, progressCallback) {
        const { StandardFonts, LineJoinStyle, pushGraphicsState, popGraphicsState, concatTransformationMatrix, setLineJoin } = PDFLib;
        const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const measure = (text, size) => font.widthOfTextAtSize(text, size);

        pageEdits.forEach(({ pageIndex, view, elements }, i) => {
            if (progressCallback) {
                progressCallback(i / pageEdits.length, `Drawing on page ${pageIndex + 1}...`);
            }

            const page = pdfDoc.getPage(pageIndex);
            const matrix = PageElements.displayToUserMatrix(view.transform, view.height);
            page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...matrix), setLineJoin(LineJoinStyle.Round));
            elements
                .flatMap(element => PageElements.primitives(element, measure))
                .forEach(primitive => this.drawPrimitive(page, primitive, font, view.height));
            page.pushOperators(popGraphicsState());
        });
    }

    // Setelah matriks halaman, ruang gambar adalah tampilan y-ke-atas setinggi height.
    drawPrimitive(page, primitive, font, height) {
        const { rgb, LineCapStyle } = PDFLib;
        const color = rgb(...PageElements.hexToRgb(primitive.color));

        if (primitive.kind === 'text') {
            page.drawText(primitive.text, { x: primitive.x, y: height - primitive.y, size: primitive.size, font, color });
            return;
        }

        // drawSvgPath membalik sumbu y sendiri, jadi titik layar (y ke bawah) dipakai langsung dari kiri atas.
        page.drawSvgPath(PageElements.svgPath(primitive), {
            x: 0,
            y: height,
            borderColor: color,
            borderWidth: primitive.width,
            borderLineCap: primitive.cap === 'round' ? LineCapStyle.Round : LineCapStyle.Butt,
        });
    }

    // Get PDF page count
    async getPageCount(pdfFile) {
        try {
            const pdfDoc = await this.loadPDFDocument(pdfFile);
            return pdfDoc.getPageCount();
        } catch (error) {
            console.error('Error getting page count:', error);
            throw new Error(`Failed to get page count: ${error.message}`);
        }
    }

    // Download PDF bytes as file
    downloadPDFBytes(pdfBytes, filename) {
        try {
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);
            
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            // Clean up URL
            setTimeout(() => URL.revokeObjectURL(url), 100);
        } catch (error) {
            console.error('Error downloading PDF:', error);
            throw new Error(`Failed to download PDF: ${error.message}`);
        }
    }

    // Generate unique filename
    generateFilename(baseName, operation, timestamp = null) {
        const time = timestamp || new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
        const nameWithoutExt = baseName.replace(/\.[^/.]+$/, '');
        return `${nameWithoutExt}_${operation}_${time}.pdf`;
    }

    // Parse a page selection like "1-3, 5" into sorted unique 1-based page numbers.
    // Empty input means all pages.
    parsePageRange(input, totalPages) {
        const text = (input || '').trim();
        if (!text || /^all$/i.test(text)) {
            return Array.from({ length: totalPages }, (_, i) => i + 1);
        }

        const pages = new Set();
        for (const part of text.split(',')) {
            const range = part.trim();
            const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(range);
            if (!match) {
                throw new Error(`Invalid page range "${range || part}". Use e.g. 1-3, 5`);
            }
            const start = Number(match[1]);
            const end = match[2] ? Number(match[2]) : start;
            if (start < 1 || end < start || end > totalPages) {
                throw new Error(`Page range "${range}" is outside 1-${totalPages}`);
            }
            for (let p = start; p <= end; p++) pages.add(p);
        }
        return [...pages].sort((a, b) => a - b);
    }

    // Validate PDF file
    async validatePDF(pdfFile) {
        try {
            await this.loadPDFDocument(pdfFile);
            return { valid: true, error: null };
        } catch (error) {
            return { valid: false, error: error.message };
        }
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PDFOperations;
}
