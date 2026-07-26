#target photoshop
app.displayDialogs = DialogModes.NO;
var ids = ['default', 'swimsuit', 'cheongsam'];
try {
    for (var i = 0; i < ids.length; i++) {
        var id = ids[i];
        var psd = new File('D:/ai/kaltsit-companion/assets/live2d/psd/Kaltsit_' + id + '_Live2D_layers.psd');
        var doc = app.open(psd);
        var out = new File('D:/ai/kaltsit-companion/assets/live2d/psd-work/' + id + '/photoshop-flattened-proof.png');
        if (out.exists) out.remove();
        var options = new PNGSaveOptions();
        options.compression = 9;
        options.interlaced = false;
        doc.saveAs(out, options, true, Extension.LOWERCASE);
        doc.close(SaveOptions.DONOTSAVECHANGES);
    }
    var done = new File('D:/ai/kaltsit-companion/assets/live2d/psd/photoshop-verify-complete.txt');
    done.open('w'); done.write('verified 3 PSD reopen/export operations'); done.close();
} catch (error) {
    var failed = new File('D:/ai/kaltsit-companion/assets/live2d/psd/photoshop-verify-error.txt');
    failed.open('w'); failed.write(error.toString() + '\nline=' + error.line); failed.close();
    throw error;
}
