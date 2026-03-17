const http = require('http');
const fs = require('fs');
const path = require('path');
const { program } = require('commander');
const { XMLBuilder } = require('fast-xml-parser');

// ── CLI параметри ──────────────────────────────────────────────
program
  .option('-i, --input <path>', 'шлях до вхідного JSON-файлу')
  .option('-h, --host <host>', 'адреса сервера')
  .option('-p, --port <port>', 'порт сервера');

program.parse(process.argv);
const { input, host, port } = program.opts();

// ── Перевірка обов'язкових параметрів ─────────────────────────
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

// ── Перевірка існування вхідного файлу ────────────────────────
if (!fs.existsSync(input)) {
  console.error('Cannot find input file');
  process.exit(1);
}

// ── XML Builder (fast-xml-parser) ─────────────────────────────
// XMLBuilder перетворює JS-об'єкт у рядок XML.
// Налаштування:
//   ignoreAttributes: false  — зберігаємо атрибути (якщо є)
//   format: true             — красиве форматування з відступами
//   indentBy: '  '           — два пробіли на рівень вкладеності
const builder = new XMLBuilder({
  ignoreAttributes: false,
  format: true,
  indentBy: '  ',
});

// ── Допоміжна функція: читання + фільтрація + формування XML ──
function buildXml(queryParams) {
  // 1. Читаємо файл синхронно всередині обробника запиту
  //    (завдання вимагає fs.readFile — асинхронний варіант нижче)
  const raw = fs.readFileSync(input, 'utf-8');
  let cars = JSON.parse(raw);

  // 2. Фільтрація: ?max_mpg=X — залишаємо авто з mpg < X
  const maxMpg = queryParams.get('max_mpg');
  if (maxMpg !== null) {
    const limit = parseFloat(maxMpg);
    cars = cars.filter((c) => c.mpg < limit);
  }

  // 3. Формуємо масив об'єктів для кожного тегу <car>
  const showCyl = queryParams.get('cylinders') === 'true';

  const carItems = cars.map((c) => {
    const item = { model: c.model };
    if (showCyl) item.cyl = c.cyl;
    item.mpg = c.mpg;
    return item;
  });

  // 4. Будуємо XML-об'єкт і серіалізуємо
  const xmlObj = { cars: { car: carItems } };
  return builder.build(xmlObj);
}

// ── HTTP-сервер ────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  // Парсимо URL для отримання query-параметрів
  const baseUrl = `http://${host}:${port}`;
  const url = new URL(req.url, baseUrl);
  const queryParams = url.searchParams;

  // Асинхронне читання файлу (вимога завдання)
  fs.readFile(input, 'utf-8', (err, raw) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Помилка читання файлу');
      return;
    }

    let cars;
    try {
      cars = JSON.parse(raw);
    } catch (parseErr) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Помилка парсингу JSON');
      return;
    }

    // Фільтрація: ?max_mpg=X
    const maxMpg = queryParams.get('max_mpg');
    if (maxMpg !== null) {
      const limit = parseFloat(maxMpg);
      cars = cars.filter((c) => c.mpg < limit);
    }

    // Відображення: ?cylinders=true додає поле cyl
    const showCyl = queryParams.get('cylinders') === 'true';

    const carItems = cars.map((c) => {
      const item = { model: c.model };
      if (showCyl) item.cyl = c.cyl;
      item.mpg = c.mpg;
      return item;
    });

    // Серіалізація у XML
    const xmlObj = { cars: { car: carItems } };
    const xmlString = builder.build(xmlObj);

    res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
    res.end(xmlString);
  });
});

// ── Запуск сервера ─────────────────────────────────────────────
server.listen(portNumber, host, () => {
  console.log(`Сервер запущено: http://${host}:${portNumber}`);
  console.log(`Вхідний файл: ${path.resolve(input)}`);
  console.log('Доступні параметри запиту:');
  console.log('  ?cylinders=true   — показати кількість циліндрів');
  console.log('  ?max_mpg=X        — фільтр: mpg < X');
});
