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
            const img = new Image();
            img.onload = async () => {
                try {
                    // Create canvas
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    canvas.width = img.width;
                    canvas.height = img.height;
                    
                    // Draw image on canvas
                    ctx.drawImage(img, 0, 0);
                    
                    // Convert to PNG data URL
                    const dataUrl = canvas.toDataURL('image/png');
                    
                    // Convert data URL to bytes
                    const base64Data = dataUrl.split(',')[1];
                    const binaryData = atob(base64Data);
                    const bytes = new Uint8Array(binaryData.length);
                    for (let i = 0; i < binaryData.length; i++) {
                        bytes[i] = binaryData.charCodeAt(i);
                    }
                    
                    // Embed as PNG
                    const image = await pdfDoc.embedPng(bytes);
                    resolve(image);
                } catch (error) {
                    reject(error);
                }
            };
            img.onerror = () => reject(new Error('Failed to load image'));
            img.src = URL.createObjectURL(imageFile);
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

    // Split PDF by selected pages
    async splitPDF(pdfFile, selectedPages, progressCallback) {
        try {
            // Load the source PDF
            const sourcePdf = await this.loadPDFDocument(pdfFile);
            const pages = sourcePdf.getPages();
            
            // Create new PDF with selected pages
            const splitPdf = await PDFLib.PDFDocument.create();
            
            // Copy selected pages
            for (let i = 0; i < selectedPages.length; i++) {
                const pageNumber = selectedPages[i];
                
                // Update progress
                if (progressCallback) {
                    progressCallback((i + 1) / selectedPages.length, `Extracting page ${pageNumber}...`);
                }
                
                // Check if page exists
                if (pageNumber > 0 && pageNumber <= pages.length) {
                    const pageIndex = pageNumber - 1;
                    const [copiedPage] = await splitPdf.copyPages(sourcePdf, [pageIndex]);
                    splitPdf.addPage(copiedPage);
                } else {
                    console.warn(`Page ${pageNumber} does not exist in the PDF`);
                }
            }

            // Final progress update
            if (progressCallback) {
                progressCallback(1, 'Finalizing split PDF...');
            }

            // Save the split PDF
            const splitPdfBytes = await splitPdf.save();
            return splitPdfBytes;
            
        } catch (error) {
            console.error('Error splitting PDF:', error);
            throw new Error(`Failed to split PDF: ${error.message}`);
        }
    }

    // Add blank pages to PDF
    async addBlankPages(pdfFile, pageCount, pageSize = 'A4') {
        try {
            // Load the source PDF
            const sourcePdf = await this.loadPDFDocument(pdfFile);
            
            // Get page dimensions
            const pageSizes = {
                'A4': [595.28, 841.89],
                'A3': [841.89, 1190.55],
                'A5': [419.53, 595.28],
                'Letter': [612, 792],
                'Legal': [612, 1008]
            };
            
            const [width, height] = pageSizes[pageSize] || pageSizes['A4'];
            
            // Add blank pages
            for (let i = 0; i < pageCount; i++) {
                sourcePdf.addPage([width, height]);
            }

            // Save the modified PDF
            const modifiedPdfBytes = await sourcePdf.save();
            return modifiedPdfBytes;
            
        } catch (error) {
            console.error('Error adding blank pages:', error);
            throw new Error(`Failed to add blank pages: ${error.message}`);
        }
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

    // Create PDF page thumbnails
    async createPageThumbnails(pdfFile, maxThumbnailSize = 200) {
        try {
            const pdfDoc = await this.loadPDFDocument(pdfFile);
            const pages = pdfDoc.getPages();
            const thumbnails = [];

            for (let i = 0; i < pages.length; i++) {
                const page = pages[i];
                const { width, height } = page.getSize();
                
                // Calculate thumbnail dimensions
                const scale = Math.min(maxThumbnailSize / width, maxThumbnailSize / height);
                const thumbnailWidth = width * scale;
                const thumbnailHeight = height * scale;

                // Create thumbnail data (simplified - in real implementation you'd use pdf.js)
                thumbnails.push({
                    pageNumber: i + 1,
                    width: thumbnailWidth,
                    height: thumbnailHeight,
                    originalWidth: width,
                    originalHeight: height,
                    thumbnail: null // Would contain actual thumbnail image
                });
            }

            return thumbnails;
        } catch (error) {
            console.error('Error creating page thumbnails:', error);
            throw new Error(`Failed to create page thumbnails: ${error.message}`);
        }
    }

    // Optimize PDF size
    async optimizePDF(pdfBytes, options = {}) {
        try {
            const pdfDoc = await PDFLib.PDFDocument.load(pdfBytes);
            
            // Apply optimization options
            const {
                compressImages = true,
                compressFonts = true,
                removeMetadata = false
            } = options;

            // Remove metadata if requested
            if (removeMetadata) {
                pdfDoc.setTitle('');
                pdfDoc.setAuthor('');
                pdfDoc.setSubject('');
                pdfDoc.setKeywords([]);
                pdfDoc.setProducer('');
                pdfDoc.setCreator('');
            }

            // Save with compression
            const optimizedBytes = await pdfDoc.save({
                useObjectStreams: true,
                compress: true
            });

            return optimizedBytes;
        } catch (error) {
            console.error('Error optimizing PDF:', error);
            throw new Error(`Failed to optimize PDF: ${error.message}`);
        }
    }

    // Extract text from PDF (basic implementation)
    async extractText(pdfFile) {
        try {
            const pdfDoc = await this.loadPDFDocument(pdfFile);
            const pages = pdfDoc.getPages();
            const textContent = [];

            for (let i = 0; i < pages.length; i++) {
                const page = pages[i];
                // Note: PDF-lib doesn't support text extraction directly
                // This would require additional libraries like pdf.js
                textContent.push({
                    pageNumber: i + 1,
                    text: `Page ${i + 1} text extraction not available with current library`
                });
            }

            return textContent;
        } catch (error) {
            console.error('Error extracting text:', error);
            throw new Error(`Failed to extract text: ${error.message}`);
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
