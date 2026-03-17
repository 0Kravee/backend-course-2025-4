const http = require('http');
const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');
const { program } = require('commander');
const { XMLBuilder } = require('fast-xml-parser');

program
  .option('-i, --input <path>', 'шлях до вхідного JSON-файлу')
  .option('-h, --host <host>', 'адреса сервера')
  .option('-p, --port <port>', 'порт сервера');

program.parse(process.argv);
const { input, host, port } = program.opts();

if (!input) {
  console.error('Missing required option: -i, --input <path>');
  process.exit(1);
}
if (!host) {
  console.error('Missing required option: -h, --host <host>');
  process.exit(1);
}
if (!port) {
  console.error('Missing required option: -p, --port <port>');
  process.exit(1);
}

const portNumber = parseInt(port);

if (!fsSync.existsSync(input)) {
  console.error('Cannot find input file');
  process.exit(1);
}

const builder = new XMLBuilder({
  ignoreAttributes: false,
  format: true,
  indentBy: '  ',
});

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>\n';
const LOG_FILE = 'requests.log';

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://' + host + ':' + portNumber);
    const queryParams = url.searchParams;

    const logEntry = new Date().toISOString() + ' ' + req.method + ' ' + req.url + '\n';
    await fs.writeFile(LOG_FILE, logEntry, { flag: 'a' });

    const raw = await fs.readFile(input, 'utf-8');

    let cars;
    try {
      cars = JSON.parse(raw);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Помилка парсингу JSON');
      return;
    }

    const maxMpg = queryParams.get('max_mpg');
    if (maxMpg !== null) {
      cars = cars.filter((c) => c.mpg < parseFloat(maxMpg));
    }

    const showCyl = queryParams.get('cylinders') === 'true';

    const carItems = cars.map((c) => {
      const item = { model: c.model };
      if (showCyl) item.cyl = c.cyl;
      item.mpg = c.mpg;
      return item;
    });

    const xmlString = builder.build({ cars: { car: carItems } });

    res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
    res.end(XML_DECLARATION + xmlString);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal Server Error: ' + err.message);
  }
});

server.listen(portNumber, host, () => {
  console.log('Сервер запущено: http://' + host + ':' + portNumber);
  console.log('Вхідний файл: ' + path.resolve(input));
});
