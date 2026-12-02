/**
 * Pattern Loader Module
 * Handles loading, parsing, and managing cross-stitch patterns
 */

class PatternLoader {
    constructor() {
        this.currentPattern = null;
        this.originalPattern = null;
        this.stitchesByCoordinate = new Map();
        this.changes = [];
        this.changeCounter = 0;
        this.availablePatterns = [
            'json/cubs.json',
            'json/liverpool.json',
            'json/japan.json',
            'json/amsterdam.json',
            'json/northern.json'
            /* 'json/cuphead.json',
            'json/dino.json',
            'json/amsterdam.json',
            'json/african.json',
            'json/messi.json' */
        ];
        this.currentIndex = 0;
    }

    /**
     * Load a pattern from a JSON file
     * @param {string} patternPath - Path to the JSON file
     * @returns {Promise<Object>} Processed pattern data
     */
    async loadPattern(patternPath) {
        try {
            const response = await fetch(patternPath);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const rawData = await response.json();
            return this.loadJSON(rawData);
        } catch (error) {
            console.error('Failed to load pattern:', error);
            throw new Error(`Pattern loading failed: ${error.message}`);
        }
    }

    /**
     * Load the next pattern in the available patterns list
     * @returns {Promise<Object>} Processed pattern data
     */
    async loadNextPattern() {
        this.currentIndex = (this.currentIndex + 1) % this.availablePatterns.length;
        return this.loadPattern(this.availablePatterns[this.currentIndex]);
    }

    /**
     * Load pattern from a File object (user uploaded file)
     * @param {File} file - The uploaded file
     * @returns {Promise<Object>} Processed pattern data
     */
    async loadFromFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const data = JSON.parse(event.target.result);
                    const processedData = this.loadJSON(data);
                    resolve(processedData);
                } catch (error) {
                    reject(new Error('Invalid pattern file format'));
                }
            };
            reader.onerror = () => reject(new Error('File reading failed'));
            reader.readAsText(file);
        });
    }

    /**
     * Extract persisted view settings from a pattern file if present.
     * @param {Object} data - Raw pattern data
     * @returns {Object|null} Normalized settings payload
     */
    extractSettings(data) {
        if (!data || typeof data !== 'object' || !data.settings || typeof data.settings !== 'object') {
            return null;
        }

        const settings = data.settings;
        const normalizedSettings = {};

        if (typeof settings.highFlag === 'boolean') {
            normalizedSettings.highFlag = settings.highFlag;
        }

        if (typeof settings.contrastFlag === 'boolean') {
            normalizedSettings.contrastFlag = settings.contrastFlag;
        }

        if (Number.isInteger(Number(settings.lastSelectedID))) {
            normalizedSettings.lastSelectedID = Number(settings.lastSelectedID);
        }

        return Object.keys(normalizedSettings).length > 0 ? normalizedSettings : null;
    }

    /**
     * Process raw JSON data into usable pattern format
     * @param {Object} data - Raw JSON data
     * @returns {Object} Processed pattern data
     */
    loadJSON(data) {
        // Validate data structure
        if (!this.validatePattern(data)) {
            throw new Error('Invalid pattern data structure');
        }

        const settings = this.extractSettings(data);

        // Convert stitches to array format
        data = this.convertFileToStitches(data);
        if (settings) {
            data.settings = settings;
        }

        // Store original and current state
        this.originalPattern = JSON.parse(JSON.stringify(data));
        this.currentPattern = data;
        this.rebuildStitchIndex();

        // Reset changes
        this.changes = [];
        this.changeCounter = 0;

        return data;
    }

    /**
     * Convert compressed stitch string to array format
     * @param {Object} data - Pattern data with compressed stitches
     * @returns {Object} Pattern data with stitch array
     */
    convertFileToStitches(data) {
        const newStitches = [];
        let dmcCode, origCode;

        // New format:
        //   - Rows separated by ":"
        //   - Stitches in a row show how many consecutive stitches of the same color there are followed by the color ID
        const rows = data.stitches.split(":");
        let stitchIndex = 0;
        for (const row of rows) {
            const stitches = row.split(",");
            for (const stitch of stitches) {
                if(stitch.trim() === "") continue;
                const [countStr, dmcID] = stitch.split("-");
                const count = parseInt(countStr);
                // Check if stitched
                const pattern = /(S)(\d+)/;
                let result = dmcID.match(pattern);
                if(result) {
                    dmcCode = this.getCodeFromId(data, result[1]);
                    origCode = this.getCodeFromId(data, result[2]);
                } else {
                    dmcCode = this.getCodeFromId(data, dmcID);
                    origCode = null;
                }
                for (let i = 0; i < count; i++) {
                    const x = stitchIndex % data.properties.width;
                    const y = Math.floor(stitchIndex / data.properties.width);
                    newStitches.push({
                        "X": x,
                        "Y": y,
                        "dmcCode": dmcCode,
                        "origCode": origCode
                    });
                    stitchIndex++;
                }
            }
        } 

        return {
            stitches: newStitches,
            properties: data.properties,
            colors: data.colors
        };
    }

    rebuildStitchIndex(pattern = this.currentPattern) {
        this.stitchesByCoordinate = this.buildStitchIndex(pattern?.stitches);
        return this.stitchesByCoordinate;
    }

    buildStitchIndex(stitches) {
        const index = new Map();
        if (!Array.isArray(stitches)) {
            return index;
        }

        for (const stitch of stitches) {
            const key = this.getCoordinateKey(stitch.X, stitch.Y);
            if (key !== null && !index.has(key)) {
                index.set(key, stitch);
            }
        }
        return index;
    }

    getStitchAt(x, y) {
        const key = this.getCoordinateKey(x, y);
        return key === null ? null : this.stitchesByCoordinate.get(key) || null;
    }

    getCoordinateKey(x, y) {
        if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) {
            return null;
        }
        return `${x},${y}`;
    }

    /**
     * Convert stitch array back to compressed string format
     * @param {Object} data - Pattern data with stitch array
     * @returns {Object} Pattern data with compressed stitches
     */
    convertStitchesToFile(data) {
        const compressedRows = [];
        const stitchesByCoordinate = data === this.currentPattern
            ? this.stitchesByCoordinate
            : this.buildStitchIndex(data.stitches);

        // New format: 
        //   - Rows separated by ":"
        //   - Stitches in a row show how many consecutive stitches of the same color there are followed by the color ID
        for (let y = 0; y < data.properties.height; y++) {
            const compressedRow = [];
            let count = 0;
            let lastCode = null;
            let lastOrigCode = null;
            for (let x = 0; x < data.properties.width; x++) {
                const stitch = stitchesByCoordinate.get(this.getCoordinateKey(x, y));
                if (!stitch) {
                    throw new Error(`Pattern is missing stitch at coordinate (${x}, ${y}).`);
                }
                const code = stitch.dmcCode;
                const origCode = stitch.origCode;
                if (code === lastCode && origCode === lastOrigCode) {
                    count++;
                } else {
                    if (lastCode !== null) {
                        compressedRow.push(
                            `${count}-${this.getIDFromCode(data, lastCode)}${this.getIDFromCode(data, lastOrigCode)}`
                        );
                    }
                    lastCode = code;
                    lastOrigCode = origCode;
                    count = 1;
                }
            }
            // Write remaining stitches in the row
            if (lastCode !== null) {
                compressedRow.push(
                    `${count}-${this.getIDFromCode(data, lastCode)}${this.getIDFromCode(data, lastOrigCode)}`
                );
            }
            compressedRows.push(compressedRow.join(","));
        }

        const exportedData = {
            stitches: compressedRows.join(":"),
            properties: data.properties,
            colors: data.colors
        };

        if (data && data.settings) {
            exportedData.settings = data.settings;
        }

        return exportedData;
    }

    /**
     * Record a change to the pattern
     * @param {number} x - X coordinate
     * @param {number} y - Y coordinate
     * @param {string} dmcCode - New DMC code
     * @param {string} originalCode - Original DMC code
     */
    recordChange(x, y, dmcCode, originalCode) {
        this.changes.push({
            X: x,
            Y: y,
            dmcCode: dmcCode,
            originalCode: originalCode,
            timestamp: new Date(),
            id: this.changeCounter
        });
    }

    /**
     * Merge recorded changes into the current pattern
     * @returns {Object} Updated pattern with changes applied
     */
    mergeChanges() {
        if (!this.originalPattern) return null;

        const merged = JSON.parse(JSON.stringify(this.originalPattern));
        const stitchesByCoordinate = this.buildStitchIndex(merged.stitches);

        // Apply all changes
        for (const change of this.changes) {
            const stitch = stitchesByCoordinate.get(this.getCoordinateKey(change.X, change.Y));
            if (stitch) {
                stitch.dmcCode = change.dmcCode;
                stitch.origCode = change.originalCode;
            }
        }

        this.currentPattern = merged;
        this.stitchesByCoordinate = stitchesByCoordinate;
        return merged;
    }

    /**
     * Undo the last change
     * @returns {Object} Updated pattern after undo
     */
    undoLastChange() {
        if (this.changes.length > 0) {
            this.changes.pop();
            this.changeCounter--;
            return this.mergeChanges();
        }
        return this.currentPattern;
    }

    /**
     * Get the current pattern with all changes applied
     * @returns {Object} Current pattern state
     */
    getCurrentPattern() {
        return this.currentPattern || this.mergeChanges();
    }

    /**
     * Get cols
     */
    getCols() {
        return this.currentPattern ? this.currentPattern.properties.width : 0;
    }

    /**
     * Get rows
     */
    getRows() {
        return this.currentPattern ? this.currentPattern.properties.height : 0;
    }   
    
    /**
     * Get pattern statistics
     * @returns {Object} Pattern information
     */
    getPatternInfo() {
        if (!this.currentPattern) return null;

        const { properties, stitches } = this.currentPattern;
        const totalStitches = stitches.length;
        const stitchedStitches = stitches.filter(s => s.dmcCode !== 'empty').length;
        const uniqueColors = new Set(stitches.map(s => s.dmcCode)).size;

        return {
            dimensions: `${properties.width}x${properties.height}`,
            totalStitches,
            stitchedStitches,
            uniqueColors,
            completionPercentage: ((stitchedStitches / totalStitches) * 100).toFixed(1),
            changesCount: this.changes.length
        };
    }

    /**
     * Validate pattern data structure
     * @param {Object} data - Pattern data to validate
     * @returns {boolean} True if valid
     */
    validatePattern(data) {
        return (
            data &&
            data.properties &&
            typeof data.properties.width === 'number' &&
            typeof data.properties.height === 'number' &&
            data.stitches &&
            Array.isArray(data.colors)
        );
    }

    /**
     * Export current pattern to JSON file
     * @returns {Object} Exportable pattern data
     */
    exportPattern(settings = null) {
        if (!this.currentPattern) return null;

        if (settings) {
            this.currentPattern.settings = settings;
        }

        const exportData = this.convertStitchesToFile(this.currentPattern);
        exportData.metadata = {
            exportedAt: new Date().toISOString(),
            changesApplied: this.changes.length,
            completion: this.getPatternInfo().completionPercentage
        };

        return exportData;
    }

    /**
     * Reset pattern to original state
     */
    resetPattern() {
        this.changes = [];
        this.changeCounter = 0;
        this.currentPattern = JSON.parse(JSON.stringify(this.originalPattern));
        this.rebuildStitchIndex();
    }

    getCodeFromId(data, id) {
        for (const color of data.colors) {
            if (color.id === id) {
                return color.dmcCode;
            }
        }
        return "";
    }

    getIDFromCode(data, dmcCode) {
        for (const color of data.colors) {
            if (color.dmcCode === dmcCode) {
                return color.id;
            }
        }
        return "";
    }
}

// Export for use in other modules
export default PatternLoader;