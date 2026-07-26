#target photoshop
app.displayDialogs = DialogModes.NO;
app.preferences.rulerUnits = Units.PIXELS;

function readJson(path) {
    var file = new File(path);
    if (!file.open('r')) throw new Error('Cannot open ' + path);
    var text = file.read();
    file.close();
    return eval('(' + text + ')');
}

function importPng(target, path, layerName, visible) {
    var source = app.open(new File(path));
    source.activeLayer.name = layerName;
    source.activeLayer.duplicate(target, ElementPlacement.PLACEATBEGINNING);
    source.close(SaveOptions.DONOTSAVECHANGES);
    target.activeLayer.name = layerName;
    target.activeLayer.visible = visible;
}

function buildPsd(id) {
    var base = 'D:/ai/kaltsit-companion/assets/live2d/psd-work/' + id + '/';
    var spec = readJson(base + 'layers.json');
    var doc = app.documents.add(spec.width, spec.height, 72, 'Kaltsit_' + id + '_Live2D_layers', NewDocumentMode.RGB, DocumentFill.TRANSPARENT, 1, BitsPerChannelType.EIGHT, 'sRGB IEC61966-2.1');
    var starterLayer = doc.artLayers[0];

    // Keep the approved full composite as a hidden visual check layer.
    importPng(doc, spec.reference, 'REFERENCE_FLATTENED_DO_NOT_RIG', false);
    starterLayer.remove();

    // layers.json is ordered bottom-to-top; PLACEATBEGINNING preserves stacking as we iterate.
    for (var i = 0; i < spec.layers.length; i++) {
        importPng(doc, spec.layers[i].file, spec.layers[i].name, true);
    }

    // Add clearly named empty paint layers for manual hidden-area completion.
    var paintTorso = doc.artLayers.add();
    paintTorso.name = 'PAINT_REQUIRED_Torso_Under_Costume';
    paintTorso.visible = false;
    var paintFace = doc.artLayers.add();
    paintFace.name = 'PAINT_REQUIRED_Face_Under_Hair';
    paintFace.visible = false;
    var paintArms = doc.artLayers.add();
    paintArms.name = 'PAINT_REQUIRED_Arms_Under_Sleeves';
    paintArms.visible = false;

    var output = new File('D:/ai/kaltsit-companion/assets/live2d/psd/Kaltsit_' + id + '_Live2D_layers.psd');
    output.parent.create();
    if (output.exists) output.remove();
    var options = new PhotoshopSaveOptions();
    options.layers = true;
    options.embedColorProfile = true;
    options.maximizeCompatibility = true;
    doc.saveAs(output, options, true, Extension.LOWERCASE);

    var report = new File(base + 'photoshop-report.txt');
    report.open('w');
    report.writeln('PSD=' + output.fsName);
    report.writeln('Photoshop=' + app.version);
    report.writeln('Width=' + doc.width.as('px'));
    report.writeln('Height=' + doc.height.as('px'));
    report.writeln('ArtLayers=' + doc.artLayers.length);
    for (var j = 0; j < doc.artLayers.length; j++) report.writeln((j + 1) + ':' + doc.artLayers[j].name + ':visible=' + doc.artLayers[j].visible);
    report.close();
    doc.close(SaveOptions.DONOTSAVECHANGES);
}

try {
    buildPsd('default');
    buildPsd('swimsuit');
    buildPsd('cheongsam');

    var done = new File('D:/ai/kaltsit-companion/assets/live2d/psd/photoshop-build-complete.txt');
    done.open('w');
    done.write('Photoshop ' + app.version + ' completed 3 layered PSD files.');
    done.close();
} catch (error) {
    var failed = new File('D:/ai/kaltsit-companion/assets/live2d/psd/photoshop-build-error.txt');
    failed.open('w');
    failed.write(error.toString() + '\nline=' + error.line);
    failed.close();
    throw error;
}
