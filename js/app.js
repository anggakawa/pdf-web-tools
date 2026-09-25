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
        // Map of tool -> primary action button id, used by Ctrl+Enter and Ctrl+O
        const toolPrimaryButton = {
            merge: 'merge-btn',
            organize: 'organize-apply',
            'pdf-to-jpg': 'pdf-to-jpg-convert',
            watermark: 'watermark-apply',
            'page-numbers': 'page-numbers-apply',
            compress: 'compress-apply',
            edit: 'edit-apply',
        };
        const toolFileInput = {
            merge: 'merge-file-input',
            organize: 'organize-file-input',
            'pdf-to-jpg': 'pdf-to-jpg-file-input',
            watermark: 'watermark-file-input',
            'page-numbers': 'page-numbers-file-input',
            compress: 'compress-file-input',
            edit: 'edit-file-input',
        };

        document.addEventListener('keydown', (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
                return;
            }

            // Ctrl/Cmd + H: Return to home
            if ((e.ctrlKey || e.metaKey) && e.key === 'h') {
                e.preventDefault();
                this.uiComponents.switchTool('home');
                return;
            }

            // Escape in the editor: cancel the active tool or selection before leaving the tool
            if (e.key === 'Escape' && this.uiComponents.currentTool === 'edit' && this.uiComponents.pdfEditor.cancel()) {
                return;
            }

            // Escape: Close modal or return home
            if (e.key === 'Escape') {
                const modal = document.getElementById('preview-modal');
                if (modal.style.display === 'block') {
                    modal.style.display = 'none';
                } else if (this.uiComponents.currentTool !== 'home') {
                    this.uiComponents.switchTool('home');
                }
                return;
            }

            const current = this.uiComponents.currentTool;

            // Delete/Backspace: remove the selected element in the editor
            if (current === 'edit' && (e.key === 'Delete' || e.key === 'Backspace')) {
                e.preventDefault();
                this.uiComponents.pdfEditor.deleteSelected();
                return;
            }

            // Ctrl/Cmd + Z: undo the last change in the editor
            if (current === 'edit' && (e.ctrlKey || e.metaKey) && e.key === 'z') {
                e.preventDefault();
                this.uiComponents.pdfEditor.undo();
                return;
            }

            // Ctrl/Cmd + O: Open file dialog for the active tool
            if ((e.ctrlKey || e.metaKey) && e.key === 'o') {
                const inputId = toolFileInput[current];
                if (inputId) {
                    e.preventDefault();
                    document.getElementById(inputId).click();
                }
                return;
            }

            // Ctrl/Cmd + Enter: Trigger the primary action of the active tool
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                const buttonId = toolPrimaryButton[current];
                if (buttonId) {
                    e.preventDefault();
                    document.getElementById(buttonId).click();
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
                <p class="fatal-error-message" style="margin-bottom: 1.5rem;"></p>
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

        errorDiv.querySelector('.fatal-error-message').textContent = message;
        document.body.appendChild(errorDiv);
    }

    // Get application status (used for debugging via window.PDFToolsApp.getStatus())
    getStatus() {
        return {
            initialized: this.isInitialized,
            currentTool: this.uiComponents?.currentTool || 'unknown',
            mergeFilesCount: this.fileHandler?.mergeFiles?.length || 0,
            hasOrganizeFile: !!this.uiComponents?.organizeFile,
            hasPdfToJpgFile: !!this.uiComponents?.pdfToJpgFile,
            hasWatermarkFile: !!this.uiComponents?.watermarkFile,
            hasPageNumbersFile: !!this.uiComponents?.pageNumbersFile,
            hasCompressFile: !!this.uiComponents?.compressFile,
            hasEditFile: !!this.uiComponents?.editFile,
        };
    }

    // Reset application state (used for debugging)
    reset() {
        if (this.fileHandler) {
            this.fileHandler.clearMergeFiles();
        }

        if (this.uiComponents) {
            this.uiComponents.organizeFile = null;
            this.uiComponents.organizePageOps = [];
            this.uiComponents.pdfToJpgFile = null;
            this.uiComponents.watermarkFile = null;
            this.uiComponents.pageNumbersFile = null;
            this.uiComponents.compressFile = null;
            this.uiComponents.editFile = null;
            this.uiComponents.updateMergeFilesList();

            document.querySelectorAll('.tool-container').forEach(container => {
                container.style.display = 'none';
            });
            document.querySelectorAll('.upload-area').forEach(area => {
                area.style.display = 'block';
            });

            this.uiComponents.switchTool('home');
        }

        this.uiComponents.showNotification('info', 'Reset', 'Application has been reset to initial state');
    }

}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', async () => {
    const app = new PDFToolsApp();
    await app.initialize();
    // Make app available globally for debugging
    window.PDFToolsApp = app;
});

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PDFToolsApp;
}
