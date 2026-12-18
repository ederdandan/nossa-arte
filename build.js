/* Reconstrói o simulador injetando a lib QR (MIT) no placeholder do template. */
const fs = require('fs');
const path = require('path');
const tpl = fs.readFileSync(path.join(__dirname, 'app-template.html'), 'utf8');
const qr = fs.readFileSync(path.join(__dirname, 'node_modules/qrcode-generator/dist/qrcode.js'), 'utf8');
const utf8 = fs.readFileSync(path.join(__dirname, 'node_modules/qrcode-generator/dist/qrcode_UTF8.js'), 'utf8');
if (!tpl.includes('/*__QRCODE_LIB__*/')) throw new Error('placeholder não encontrado');
const out = tpl.replace('/*__QRCODE_LIB__*/', () => qr + '\n' + utf8); // função: evita $&/$' da lib serem interpretados
for (const name of ['index.html']) {
  fs.writeFileSync(path.join(__dirname, name), out);
  console.log(name, out.length, 'bytes');
}
