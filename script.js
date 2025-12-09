const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const widthInput = document.getElementById('widthInput');
const heightInput = document.getElementById('heightInput');
const resetButton = document.getElementById('resetButton');
const addImageButton = document.getElementById('addImageButton');
const imageInput = document.getElementById('imageInput');
const infoDiv = document.getElementById('info');
const previewImg = document.getElementById('canvasPreview');

let svgImage = null;
let currentImage = null;
let imagePositions = [];
let PRESET_POSITIONS = [];
let previewUrl = null;

function normalizeTo512(image) {
    if (image.width === 512 && image.height === 512) return image;
    const offscreen = document.createElement('canvas');
    offscreen.width = 512;
    offscreen.height = 512;
    const ctx2 = offscreen.getContext('2d');
    ctx2.clearRect(0, 0, 512, 512);
    ctx2.drawImage(image, 0, 0, 512, 512);
    return offscreen;
}

function clearPreview() {
    if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        previewUrl = null;
    }
    previewImg.style.display = 'none';
    previewImg.removeAttribute('src');
}

function applyCanvasSizeFromInputs() {
    const rawWidth = parseInt(widthInput.value, 10);
    const rawHeight = parseInt(heightInput.value, 10);
    const width = Math.min(Math.max(isNaN(rawWidth) ? 1024 : rawWidth, 256), 2048);
    const height = Math.min(Math.max(isNaN(rawHeight) ? 1024 : rawHeight, 256), 2048);
    if (width !== rawWidth) widthInput.value = width;
    if (height !== rawHeight) heightInput.value = height;
    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
    }
}

function updatePreview() {
    if (!currentImage) {
        clearPreview();
        return;
    }

    canvas.toBlob(blob => {
        if (!blob) return;
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
        }
        previewUrl = URL.createObjectURL(blob);
        previewImg.src = previewUrl;
        previewImg.style.display = 'block';
    }, 'image/png');
}

async function loadPresets() {
    try {
        const response = await fetch('./presets.json');
        PRESET_POSITIONS = await response.json();
    } catch (error) {
        console.error('Failed to load preset positions:', error);
        infoDiv.textContent = 'Failed to load preset positions';
    }
}

async function loadSVG(svgPath) {
    try {
        const response = await fetch(svgPath);
        const svgText = await response.text();

        const img = new Image();
        const blob = new Blob([svgText], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);

        img.onload = function() {
            svgImage = img;
            widthInput.value = 1024;
            heightInput.value = 1024;
            applyCanvasSizeFromInputs();
            redrawCanvas();

            URL.revokeObjectURL(url);
        };

        img.onerror = function() {
            infoDiv.textContent = 'Failed to load SVG: ' + svgPath;
            console.error('Failed to load SVG:', svgPath);
        };

        img.src = url;
    } catch (error) {
        console.error('Error loading SVG:', error);
        infoDiv.textContent = 'Error: ' + error.message;
    }
}

function redrawCanvas() {
    if (!svgImage) return;

    applyCanvasSizeFromInputs();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(svgImage, 0, 0, canvas.width, canvas.height);

    if (currentImage) {
        const sx = canvas.width / 1024;
        const sy = canvas.height / 1024;
        imagePositions.forEach(pos => {
            if (pos.visible && pos.baseWidth > 0 && pos.baseHeight > 0) {
                const drawX = (pos.baseX || 0) * sx;
                const drawY = (pos.baseY || 0) * sy;
                const drawW = (pos.baseWidth || 0) * sx * (pos.scaleX || 1);
                const drawH = (pos.baseHeight || 0) * sy * (pos.scaleY || 1);
                ctx.save();
                ctx.translate(drawX, drawY);
                ctx.rotate((pos.rotation || 0) * Math.PI / 180);
                ctx.drawImage(currentImage, 0, 0, drawW, drawH);
                ctx.restore();
            }
        });
        updatePreview();
    } else {
        clearPreview();
    }
}

resetButton.addEventListener('click', function() {
    if (svgImage) {
        widthInput.value = 1024;
        heightInput.value = 1024;
        applyCanvasSizeFromInputs();
        currentImage = null;
        imagePositions = [];
        redrawCanvas();
        infoDiv.textContent = `Canvas reset to original size: ${canvas.width} x ${canvas.height}`;
    }
});

loadSVG('./base.svg');

loadPresets();

function handleSizeInputChange() {
    applyCanvasSizeFromInputs();
    redrawCanvas();
}

widthInput.addEventListener('change', handleSizeInputChange);
heightInput.addEventListener('change', handleSizeInputChange);

addImageButton.addEventListener('click', function() {
    imageInput.click();
});

imageInput.addEventListener('change', function(e) {
    const files = e.target.files;
    if (files.length === 0) return;
    
    const file = files[0];
    
    if (!file.type.startsWith('image/')) {
        infoDiv.textContent = 'Please select a valid image file';
        return;
    }
    
    const reader = new FileReader();
    reader.onload = function(event) {
        const img = new Image();
        img.onload = function() {
            const normalized = normalizeTo512(img);
            currentImage = normalized;
            
            imagePositions = PRESET_POSITIONS.map(preset => {
                return {
                    baseX: preset.x,
                    baseY: preset.y,
                    baseWidth: normalized.width,
                    baseHeight: normalized.height,
                    rotation: preset.rotation,
                    scaleX: preset.scaleX,
                    scaleY: preset.scaleY,
                    visible: true
                };
            });
            redrawCanvas();
            infoDiv.textContent = `Image loaded: ${file.name}`;
        };
        img.src = event.target.result;
    };
    reader.readAsDataURL(file);
    
    imageInput.value = '';
});

