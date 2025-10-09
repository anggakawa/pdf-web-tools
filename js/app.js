// Main Application Class
class PDFToolsApp {
    constructor() {
        this.fileHandler = null;
        this.pdfOperations = null;
        this.uiComponents = null;
        this.isInitialized = false;
    }

    // Initialize the application
    async initialize() {
        try {
            // Check if PDF-lib is available
            if (typeof PDFLib === 'undefined') {
                throw new Error('PDF-lib library is not loaded. Please check your internet connection.');
            }

            // Initialize modules
            this.fileHandler = new FileHandler();
            this.pdfOperations = new PDFOperations();
            this.uiComponents = new UIComponents(this.fileHandler, this.pdfOperations);

            // Initialize UI components
            this.uiComponents.initialize();

            // Setup keyboard shortcuts
            this.setupKeyboardShortcuts();

            // Setup error handling
            this.setupErrorHandling();

            // Setup service worker for offline support (optional)
            this.setupServiceWorker();

            this.isInitialized = true;
            console.log('PDF Tools Application initialized successfully');

            // Show welcome notification
            this.uiComponents.showNotification('info', 'Welcome', 'PDF Tools is ready to use! Start by uploading files.');

        } catch (error) {
            console.error('Failed to initialize application:', error);
            this.showFatalError(error.message);
        }
    }

    // Setup keyboard shortcuts
    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Only handle shortcuts when not in input fields
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
                return;
            }

            // Ctrl/Cmd + M: Switch to Merge tool
            if ((e.ctrlKey || e.metaKey) && e.key === 'm') {
                e.preventDefault();
                this.uiComponents.switchTool('merge');
            }

            // Ctrl/Cmd + S: Switch to Split tool
            if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                e.preventDefault();
                this.uiComponents.switchTool('split');
            }

            // Escape: Close modal
            if (e.key === 'Escape') {
                const modal = document.getElementById('preview-modal');
                if (modal.style.display === 'block') {
                    modal.style.display = 'none';
                }
            }

            // Ctrl/Cmd + O: Open file dialog
            if ((e.ctrlKey || e.metaKey) && e.key === 'o') {
                e.preventDefault();
                if (this.uiComponents.currentTool === 'merge') {
                    document.getElementById('merge-file-input').click();
                } else {
                    document.getElementById('split-file-input').click();
                }
            }

            // Ctrl/Cmd + Enter: Execute current operation
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                if (this.uiComponents.currentTool === 'merge') {
                    document.getElementById('merge-btn').click();
                } else {
                    document.getElementById('split-btn').click();
                }
            }
        });
    }

    // Setup global error handling
    setupErrorHandling() {
        // Handle unhandled promise rejections
        window.addEventListener('unhandledrejection', (e) => {
            console.error('Unhandled promise rejection:', e.reason);
            this.uiComponents.showNotification('error', 'Unexpected Error', 'An unexpected error occurred. Please try again.');
        });

        // Handle JavaScript errors
        window.addEventListener('error', (e) => {
            console.error('JavaScript error:', e.error);
            this.uiComponents.showNotification('error', 'Application Error', 'An error occurred in the application. Please refresh the page.');
        });
    }

    // Setup service worker for offline support
    async setupServiceWorker() {
        if ('serviceWorker' in navigator) {
            try {
                // Register service worker if available
                // const registration = await navigator.serviceWorker.register('/sw.js');
                // console.log('ServiceWorker registration successful');
            } catch (error) {
                console.log('ServiceWorker registration failed:', error);
            }
        }
    }

    // Show fatal error message
    showFatalError(message) {
        const errorDiv = document.createElement('div');
        errorDiv.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.8);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 9999;
            color: white;
            font-family: Arial, sans-serif;
        `;

        errorDiv.innerHTML = `
            <div style="text-align: center; max-width: 500px; padding: 2rem;">
                <h2 style="color: #ef4444; margin-bottom: 1rem;">Application Error</h2>
                <p style="margin-bottom: 1.5rem;">${message}</p>
                <button onclick="location.reload()" style="
                    background: #ef4444;
                    color: white;
                    border: none;
                    padding: 0.75rem 1.5rem;
                    border-radius: 0.5rem;
                    cursor: pointer;
                    font-size: 1rem;
                ">Reload Page</button>
            </div>
        `;

        document.body.appendChild(errorDiv);
    }

    // Get application status
    getStatus() {
        return {
            initialized: this.isInitialized,
            currentTool: this.uiComponents?.currentTool || 'unknown',
            mergeFilesCount: this.fileHandler?.mergeFiles?.length || 0,
            hasSplitFile: this.fileHandler?.splitFile !== null,
            selectedPagesCount: this.uiComponents?.selectedPages?.size || 0
        };
    }

    // Reset application state
    reset() {
        if (this.fileHandler) {
            this.fileHandler.clearMergeFiles();
            this.fileHandler.clearSplitFile();
        }
        
        if (this.uiComponents) {
            this.uiComponents.selectedPages.clear();
            this.uiComponents.updateMergeFilesList();
            
            // Reset split view
            const splitContainer = document.getElementById('split-container');
            if (splitContainer) {
                splitContainer.style.display = 'none';
            }
            
            // Reset upload areas
            const uploadAreas = document.querySelectorAll('.upload-area');
            uploadAreas.forEach(area => {
                area.style.display = 'block';
            });
        }

        this.uiComponents.showNotification('info', 'Reset', 'Application has been reset to initial state');
    }

    // Export application data (for debugging)
    exportData() {
        const data = {
            status: this.getStatus(),
            mergeFiles: this.fileHandler?.mergeFiles || [],
            splitFile: this.fileHandler?.splitFile || null,
            selectedPages: Array.from(this.uiComponents?.selectedPages || []),
            timestamp: new Date().toISOString()
        };

        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        
        const link = document.createElement('a');
        link.href = url;
        link.download = 'pdf-tools-debug.json';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        URL.revokeObjectURL(url);
    }

    // Import application data (for debugging)
    importData(jsonData) {
        try {
            const data = typeof jsonData === 'string' ? JSON.parse(jsonData) : jsonData;
            
            // This would require implementing import functionality
            // For now, just log the data
            console.log('Import data:', data);
            
            this.uiComponents.showNotification('info', 'Import', 'Data import functionality not yet implemented');
        } catch (error) {
            console.error('Import error:', error);
            this.uiComponents.showNotification('error', 'Import Error', 'Failed to import data');
        }
    }
}

// Application initialization
let app = null;

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', async () => {
    app = new PDFToolsApp();
    await app.initialize();
});

// Make app available globally for debugging
window.PDFToolsApp = app;

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PDFToolsApp;
}
