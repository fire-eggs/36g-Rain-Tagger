/* global performExploreLink, clearAll */

const container = document.getElementById('results');
const theme = "dark";

function colorForWeight(weight) {
  //const theme = document.documentElement.dataset.theme;
  const t = weight;

  if (theme === "light") { return `hsl(${210 - t*160}, 70%, 40%)`; }
  if (theme === "solarized") { return `hsl(${195 - t*60}, 55%, 35%)`; }
  if (theme === "neon") { return `hsl(${280 - t*240}, 100%, 65%)`; }
  return `hsl(${210 - t*185}, 85%, ${55 - t*10}%)`; // dark
}

function fontSizeForWeight(w) {
  const minF = 14; //parseInt(minFontInput.value);
  const maxF = 44; //parseInt(maxFontInput.value);
  return minF + w * (maxF - minF);
}

function handleCloudRadioChange() {
    const selectedOption1 = document.querySelector('input[name="expOptions"]:checked').value;
    const selectedOption2 = document.querySelector('input[name="TTOptions"]:checked').value;
    performCloud(selectedOption1,selectedOption2);
}

function tagClick(tagname, tagId) {
    window.inRandom = false;
    window.inRecent = false;
    performExploreLink(tagId, tagname);
}

function renderControls() {

    let html = `<form name="blah">`; // necessary for the radio buttons to actually 'check'

    html += "<br>Tag Category: ";
    // tag "type" selector: general/character, future "artist"
    html += `<input type="radio" id="TTgeneral" name="TTOptions" value="G" onChange="handleCloudRadioChange()">General</input>
    <input type="radio" id="TTchar" name="TTOptions" value="C" onChange="handleCloudRadioChange()">Character</input>
    `;

    html += "<br>";

    html += "Sexiness Level:";
    html += `<input type="radio" id="Rgeneral" name="expOptions" value="G" onChange="handleCloudRadioChange()">General</input>
    <input type="radio" id="Rsuggest" name="expOptions" value="S" onChange="handleCloudRadioChange()">Sensitive</input>
    <input type="radio" id="Rquest" name="expOptions" value="Q" onChange="handleCloudRadioChange()">Questionable</input>
    <input type="radio" id="Rexpl" name="expOptions" value="X" onChange="handleCloudRadioChange()">Explicit</input>
    `;

    html += `</form>`;

    return html;
}

async function performCloud(selExpOption,selTypeOption) {

    clearAll();

    // Ask web server for words
    const params = new URLSearchParams();
    params.append('expOption', selExpOption);
    params.append('tagType', selTypeOption);

    try {
        const resp = await fetch(`/cloud_tags?${params.toString()}`);
        if (!resp.ok) { console.error(new Error(`cloud_tags failed: ${resp.status}`)); return; }
        renderCloud(await resp.json(), selExpOption, selTypeOption);
    } catch (err) { console.error(err); }
}

const CELL_SIZE = 64;
const MAX_ATTEMPTS = 2500; //1200;

let grid = new Map();

function intersects(a, b) {
    return !(
        a.right <= b.left ||
        a.left >= b.right ||
        a.bottom <= b.top ||
        a.top >= b.bottom
    );
}

function getCells(rect) {
    const cells = [];

    const x1 = Math.floor(rect.left / CELL_SIZE);
    const x2 = Math.floor(rect.right / CELL_SIZE);
    const y1 = Math.floor(rect.top / CELL_SIZE);
    const y2 = Math.floor(rect.bottom / CELL_SIZE);

    for (let x = x1; x <= x2; x++) {
        for (let y = y1; y <= y2; y++) {
            cells.push(`${x},${y}`);
        }
    }

    return cells;
}

function canPlace(rect) {
    const checked = new Set();

    for (const cell of getCells(rect)) {
        const entries = grid.get(cell);

        if (!entries) continue;

        for (const other of entries) {
            if (checked.has(other)) continue;

            checked.add(other);

            if (intersects(rect, other)) {
                return false;
            }
        }
    }

    return true;
}

function registerRect(rect) {
    for (const cell of getCells(rect)) {
        if (!grid.has(cell)) {
            grid.set(cell, []);
        }

        grid.get(cell).push(rect);
    }
}

function placeWord(item, cx, cy, width, height) {

    const angleStep = 0.3; //0.25;
    const radiusStep = 0.15; //0.10;

    for (let i = 0; i < MAX_ATTEMPTS; i++) {

        const angle = i * angleStep;
        const radius = 2 + i * radiusStep;

        const centerX = cx + radius * Math.cos(angle);
        const centerY = cy + radius * Math.sin(angle);

        const rect = {
            left: centerX - width / 2,
            top: centerY - height / 2,
            right: centerX + width / 2,
            bottom: centerY + height / 2
        };

        if (
            rect.left < 0 ||
            rect.top < 0 ||
            rect.right > container.clientWidth ||
            rect.bottom > container.clientHeight
        ) {
            continue;
        }

        if (canPlace(rect)) {
            registerRect(rect);

            item.el.style.left = rect.left + "px";
            item.el.style.top = rect.top + "px";

            return true;
        }
    }

    return false;
}

function renderCloud(words, selExpOption, selTypeOption) {

    container.style.height = "100%"; // Necessary FIRST otherwise container.clientHeight will be zero
    container.innerHTML = renderControls();

    const width = container.clientWidth;
    const height = container.clientHeight - 175; // shift downward to bypass controls

    if (!width || height < 1) return;

    grid = new Map();

    const fragment = document.createDocumentFragment();

    // Prepare all elements first.
    const items = words.results.map(result => {

        const weight = Math.pow(result[2], 1.4);

        const el = document.createElement("div");

        el.className = "word";
        el.textContent = result[0];
        el.style.fontSize = fontSizeForWeight(weight) + "px";
        el.style.color = colorForWeight(weight);
        el.style.position = "absolute";

        el.addEventListener("click", () => {
            tagClick(result[0], result[1]);
        });

        fragment.appendChild(el);

        return { el, weight, width: 0, height: 0 };
    });

    container.appendChild(fragment);

    // Measure all elements once.
    for (const item of items) {
        const rect = item.el.getBoundingClientRect();

        item.width = rect.width + 4;
        item.height = rect.height + 2;
    }

    // Largest words first.
    items.sort((a, b) =>
        (b.width * b.height) - (a.width * a.height)
    );

    const cx = width / 2;
    const cy = 175 + (height / 2);

    for (const item of items) {

        if (!placeWord(item, cx, cy, item.width, item.height )) {
            item.el.remove();
        }
    }

    document.blah.expOptions.value = selExpOption;
    document.blah.TTOptions.value = selTypeOption;

    container.style.removeProperty("height");
}
