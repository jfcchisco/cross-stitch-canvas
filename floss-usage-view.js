export default class FlossUsageView {
    constructor(colorTemplate, colorContainer, onSelectColor, onSortTable, onApplySort) {
        this.colorTemplate = colorTemplate;
        this.colorContainer = colorContainer;
        this.onSelectColor = onSelectColor;
        this.onSortTable = onSortTable;
        this.onApplySort = onApplySort;
        this.searchQuery = "";
    }

    render({
        colorArray,
        paletteColorArray,
        sortMode,
        stitched,
        totalStitches,
        currentPattern,
        colorCount,
        highlightedColor
    }) {
        const height = currentPattern.properties.height;
        const width = currentPattern.properties.width;
        const heightCm = (height * 0.185).toFixed(1);
        const widthCm = (width * 0.185).toFixed(1);
        document.getElementById("properties").innerHTML =
            `<b>Dimensions:</b>&nbsp${height}h x ${width}w (${heightCm}cm x ${widthCm}cm)`;

        const percentage = ((stitched * 100) / totalStitches).toFixed(2);
        document.getElementById("progress").innerHTML =
            `<b>Progress:</b>&nbsp${stitched}/${totalStitches} stitched (${percentage}%)`;
        document.getElementById("flossCount").innerHTML = `<b>Color count:</b>&nbsp${colorCount}`;

        this.renderColorSelectors(paletteColorArray);
        const sortingControls = this.createSortingControls(sortMode);
        const searchControl = this.createSearchControl();

        const table = document.createElement("table");
        const headerRow = document.createElement("tr");
        for (const heading of ["Color", "Symbol", "Code", "Name", "Count", "Largest cluster"]) {
            const cell = document.createElement("th");
            cell.textContent = heading;
            headerRow.appendChild(cell);
        }
        table.appendChild(headerRow);
        const tableBody = document.createElement("tbody");

        for (const color of colorArray) {
            if (color.code === "empty") {
                continue;
            }

            const row = document.createElement("tr");
            row.className = "floss-color-row";
            row.title = `Select ${color.code} - ${color.name}`;
            row.addEventListener("click", () => this.onSelectColor(color.code, color.symbol));
            const swatch = document.createElement("td");
            swatch.style.backgroundColor = `rgb(${color.R},${color.G},${color.B})`;
            row.appendChild(swatch);

            this.appendCell(row, color.symbol, "center", color.code === highlightedColor);
            this.appendCell(row, color.code, "right", color.code === highlightedColor);
            this.appendCell(row, color.name, null, color.code === highlightedColor);
            this.appendCell(row, color.count, "right", color.code === highlightedColor);
            this.appendCell(row, color.largestCluster, "right", color.code === highlightedColor);
            tableBody.appendChild(row);
        }
        table.appendChild(tableBody);
        this.filterTableRows(table, this.searchQuery);
        searchControl.input.addEventListener("input", () => {
            this.searchQuery = searchControl.input.value;
            this.filterTableRows(table, this.searchQuery);
        });

        const modalList = document.getElementById("modalList");
        modalList.replaceChildren(sortingControls, searchControl.container, table);
    }

    createSearchControl() {
        const container = document.createElement("div");
        container.className = "floss-search-control";

        const label = document.createElement("label");
        label.htmlFor = "flossTableSearch";
        label.textContent = "Search colors:";

        const input = document.createElement("input");
        input.id = "flossTableSearch";
        input.type = "search";
        input.placeholder = "Filter table values...";
        input.value = this.searchQuery;
        input.autocomplete = "off";

        container.append(label, input);
        return { container, input };
    }

    filterTableRows(table, query) {
        const normalizedQuery = query.trim().toLocaleLowerCase();
        for (const row of table.tBodies[0].rows) {
            row.hidden = !row.textContent.toLocaleLowerCase().includes(normalizedQuery);
        }
    }

    createSortingControls(sortMode) {
        const controls = document.createElement("div");
        controls.className = "floss-sort-controls";

        const label = document.createElement("label");
        label.htmlFor = "flossSortMode";
        label.textContent = "Sort by:";

        const select = document.createElement("select");
        select.id = "flossSortMode";
        const sortOptions = [
            ["count-desc", "Remaining stitches (most to fewest)"],
            ["cluster-desc", "Largest color cluster (largest first)"],
            ["shade-dark-bright", "Rainbow shades (dark to bright)"],
            ["shade-bright-dark", "Rainbow shades (bright to dark)"]
        ];
        for (const [value, text] of sortOptions) {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = text;
            select.appendChild(option);
        }
        select.value = sortMode;

        const sortButton = document.createElement("button");
        sortButton.type = "button";
        sortButton.textContent = "Sort table";
        sortButton.addEventListener("click", () => this.onSortTable(select.value));

        const applyButton = document.createElement("button");
        applyButton.type = "button";
        applyButton.textContent = "Apply to color list";
        applyButton.title = "Apply the current table sort to the color list";
        applyButton.addEventListener("click", () => this.onApplySort());

        controls.append(label, select, sortButton, applyButton);
        return controls;
    }

    renderColorSelectors(colorArray) {
        this.colorContainer.replaceChildren();
        for (const color of colorArray) {
            if (!((color.code !== "empty" && color.count > 0) || color.code === "stitched")) {
                continue;
            }

            const colorDiv = this.colorTemplate.content.cloneNode(true).children[0];
            const colorBack = colorDiv.querySelector("[data-color-back]");
            const colorFront = colorDiv.querySelector("[data-color]");
            const colorId = colorDiv.querySelector("[data-color-id]");
            colorId.textContent = color.symbol;
            colorId.style.color = (
                (color.R * 0.299) + (color.G * 0.587) + (color.B * 0.114) > 186
            ) ? "black" : "white";

            colorFront.style.backgroundColor = `rgb(${color.R},${color.G},${color.B})`;
            colorFront.title = `${color.code} - ${color.name}`;
            colorFront.addEventListener("click", () => this.onSelectColor(color.code, color.symbol));
            if (colorBack) {
                colorBack.classList.add("holyS");
            }
            this.colorContainer.append(colorDiv);
        }
    }

    appendCell(row, value, alignment, highlighted) {
        const cell = document.createElement("td");
        cell.textContent = value;
        if (alignment) {
            cell.style.textAlign = alignment;
        }
        if (highlighted) {
            cell.style.backgroundColor = "#ffff77";
        }
        row.appendChild(cell);
    }
}
