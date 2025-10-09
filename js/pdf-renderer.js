class PDFRenderer {
    constructor() {
        this.pdfDocs = new Map(); // Cache loaded PDF documents
        this.renderedPages = new Map(); // Cache rendered page thumbnails
        this.initialized = false;
    }

    // Initialize PDF.js
    async initialize() {
        if (this.initialized) return;

        try {
            // Set up PDF.js worker
            if (typeof pdfjsLib !== 'undefined') {
                pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
                this.initialized = true;
                console.log('PDF.js initialized successfully');
            } else {
                throw new Error('PDF.js library not loaded');
            }
        } catch (error) {
            console.error('Failed to initialize PDF.js:', error);
            throw error;
        }
    }

    // Load PDF document
    async loadPDF(file) {
        if (!this.initialized) {
            await this.initialize();
        }

        try {
            // Create a unique key for this file
            const fileKey = this.getFileKey(file);
            
            // Check if already loaded
            if (this.pdfDocs.has(fileKey)) {
                return this.pdfDocs.get(fileKey);
            }

            // Read file as array buffer
            const arrayBuffer = await this.fileToArrayBuffer(file);
            
            // Load PDF document
            const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
            const pdfDoc = await loadingTask.promise;
            
            // Cache the document
            this.pdfDocs.set(fileKey, pdfDoc);
            
            return pdfDoc;
        } catch (error) {
            console.error('Error loading PDF:', error);
            throw new Error(`Failed to load PDF: ${error.message}`);
        }
    }

    // Convert file to array buffer
    fileToArrayBuffer(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = (e) => reject(new Error('Failed to read file'));
            reader.readAsArrayBuffer(file);
        });
    }

    // Get unique key for file
    getFileKey(file) {
        return `${file.name}_${file.size}_${file.lastModified}`;
    }

    // Get PDF page count
    async getPageCount(file) {
        try {
            const pdfDoc = await this.loadPDF(file);
            return pdfDoc.numPages;
        } catch (error) {
            console.error('Error getting page count:', error);
            throw error;
        }
    }

    // Render PDF page to canvas
    async renderPage(file, pageNumber, scale = 1.0) {
        if (!this.initialized) {
            await this.initialize();
        }

        try {
            const fileKey = this.getFileKey(file);
            const pageKey = `${fileKey}_${pageNumber}_${scale}`;
            
            // Check if already rendered
            if (this.renderedPages.has(pageKey)) {
                return this.renderedPages.get(pageKey);
            }

            // Load PDF document
            const pdfDoc = await this.loadPDF(file);
            
            // Get page
            const page = await pdfDoc.getPage(pageNumber);
            
            // Create canvas
            const viewport = page.getViewport({ scale });
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            
            // Set canvas dimensions
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            
            // Render page
            const renderContext = {
                canvasContext: context,
                viewport: viewport
            };
            
            await page.render(renderContext).promise;
            
            // Cache the rendered page
            this.renderedPages.set(pageKey, canvas);
            
            return canvas;
        } catch (error) {
            console.error('Error rendering page:', error);
            throw new Error(`Failed to render page ${pageNumber}: ${error.message}`);
        }
    }

    // Render PDF page as data URL
    async renderPageAsDataURL(file, pageNumber, scale = 1.0) {
        try {
            const canvas = await this.renderPage(file, pageNumber, scale);
            return canvas.toDataURL('image/png');
        } catch (error) {
            console.error('Error rendering page as data URL:', error);
            throw error;
        }
    }

    // Create thumbnail for PDF page
    async createThumbnail(file, pageNumber, maxWidth = 200, maxHeight = 300) {
        try {
            // Load PDF to get page dimensions
            const pdfDoc = await this.loadPDF(file);
            const page = await pdfDoc.getPage(pageNumber);
            const viewport = page.getViewport({ scale: 1.0 });
            
            // Calculate scale to fit within max dimensions
            const scaleX = maxWidth / viewport.width;
            const scaleY = maxHeight / viewport.height;
            const scale = Math.min(scaleX, scaleY, 1.0);
            
            // Render page with calculated scale
            const canvas = await this.renderPage(file, pageNumber, scale);
            
            return {
                canvas: canvas,
                dataUrl: canvas.toDataURL('image/png'),
                width: canvas.width,
                height: canvas.height,
                pageNumber: pageNumber
            };
        } catch (error) {
            console.error('Error creating thumbnail:', error);
            throw error;
        }
    }

    // Render all pages as thumbnails
    async createAllThumbnails(file, maxWidth = 200, maxHeight = 300) {
        try {
            const pdfDoc = await this.loadPDF(file);
            const numPages = pdfDoc.numPages;
            const thumbnails = [];
            
            for (let i = 1; i <= numPages; i++) {
                const thumbnail = await this.createThumbnail(file, i, maxWidth, maxHeight);
                thumbnails.push(thumbnail);
            }
            
            return thumbnails;
        } catch (error) {
            console.error('Error creating all thumbnails:', error);
            throw error;
        }
    }

    // Render PDF page to existing canvas
    async renderPageToCanvas(file, pageNumber, canvas, scale = 1.0) {
        if (!this.initialized) {
            await this.initialize();
        }

        try {
            const pdfDoc = await this.loadPDF(file);
            const page = await pdfDoc.getPage(pageNumber);
            
            // Get viewport
            const viewport = page.getViewport({ scale });
            
            // Set canvas dimensions
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            
            // Clear canvas
            const context = canvas.getContext('2d');
            context.clearRect(0, 0, canvas.width, canvas.height);
            
            // Render page
            const renderContext = {
                canvasContext: context,
                viewport: viewport
            };
            
            await page.render(renderContext).promise;
            
            return canvas;
        } catch (error) {
            console.error('Error rendering page to canvas:', error);
            throw error;
        }
    }

    // Get PDF metadata
    async getMetadata(file) {
        try {
            const pdfDoc = await this.loadPDF(file);
            const metadata = await pdfDoc.getMetadata();
            
            return {
                title: metadata.info?.Title || '',
                author: metadata.info?.Author || '',
                subject: metadata.info?.Subject || '',
                creator: metadata.info?.Creator || '',
                producer: metadata.info?.Producer || '',
                creationDate: metadata.info?.CreationDate || null,
                modificationDate: metadata.info?.ModDate || null,
                pageSize: await this.getPageSize(file, 1)
            };
        } catch (error) {
            console.error('Error getting PDF metadata:', error);
            return null;
        }
    }

    // Get page size
    async getPageSize(file, pageNumber = 1) {
        try {
            const pdfDoc = await this.loadPDF(file);
            const page = await pdfDoc.getPage(pageNumber);
            const viewport = page.getViewport({ scale: 1.0 });
            
            return {
                width: viewport.width,
                height: viewport.height,
                orientation: viewport.width > viewport.height ? 'landscape' : 'portrait'
            };
        } catch (error) {
            console.error('Error getting page size:', error);
            return null;
        }
    }

    // Clear cached data for a specific file
    clearCache(file = null) {
        if (file) {
            const fileKey = this.getFileKey(file);
            
            // Remove PDF document from cache
            this.pdfDocs.delete(fileKey);
            
            // Remove rendered pages from cache
            for (const [key, value] of this.renderedPages.entries()) {
                if (key.startsWith(fileKey)) {
                    this.renderedPages.delete(key);
                }
            }
        } else {
            // Clear all cached data
            this.pdfDocs.clear();
            this.renderedPages.clear();
        }
    }

    // Check if PDF is password protected
    async isPasswordProtected(file) {
        try {
            const arrayBuffer = await this.fileToArrayBuffer(file);
            const loadingTask = pdfjsLib.getDocument({ 
                data: arrayBuffer,
                password: '' // Try without password first
            });
            
            await loadingTask.promise;
            return false; // No password required
        } catch (error) {
            if (error.name === 'PasswordException') {
                return true; // Password protected
            }
            throw error; // Other error
        }
    }

    // Get rendering statistics
    getStats() {
        return {
            cachedDocuments: this.pdfDocs.size,
            cachedPages: this.renderedPages.size,
            initialized: this.initialized
        };
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PDFRenderer;
}
