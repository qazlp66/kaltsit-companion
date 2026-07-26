#target photoshop
app.displayDialogs = DialogModes.NO;
var f = new File('D:/ai/kaltsit-companion/photoshop-smoke.txt');
f.open('w');
f.write(app.version + '\n' + app.name);
f.close();
