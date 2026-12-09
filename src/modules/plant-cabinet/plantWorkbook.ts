type Cell = string | number | undefined;

export interface PlantWorkbookSheet {
  name: string;
  headers: readonly string[];
  rows: readonly (readonly Cell[])[];
}

const encoder = new TextEncoder();
const sheetNs = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const documentRel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packageRel = 'http://schemas.openxmlformats.org/package/2006/relationships';
const contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const xmlHeader = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function xml(value: string) {
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/gu, '').replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

function columnName(index: number) {
  let name = '';
  for (let position = index + 1; position > 0; position = Math.floor((position - 1) / 26)) {
    name = String.fromCharCode(65 + (position - 1) % 26) + name;
  }
  return name;
}

function cellXml(value: Cell, column: number, row: number) {
  if (value === undefined) return '';
  const location = `r="${columnName(column)}${row}"`;
  if (typeof value === 'number') return Number.isFinite(value) ? `<c ${location}><v>${value}</v></c>` : '';
  const style = row === 1 ? ' s="1"' : '';
  return `<c ${location}${style} t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
}

function worksheet({ headers, rows }: PlantWorkbookSheet) {
  const range = `A1:${columnName(headers.length - 1)}${rows.length + 1}`;
  const columns = headers.map((title, column) => {
    const contentWidth = rows.reduce((width, row) => Math.max(width, String(row[column] ?? '').length), title.length);
    const width = Math.max(11, Math.min(58, contentWidth + 3));
    return `<col min="${column + 1}" max="${column + 1}" width="${width}" customWidth="1"/>`;
  });
  const data = [headers, ...rows].map((row, index) => `<row r="${index + 1}">${row.map((value, column) => cellXml(value, column, index + 1)).join('')}</row>`);
  return `${xmlHeader}<worksheet xmlns="${sheetNs}"><dimension ref="${range}"/>
    <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
    <cols>${columns.join('')}</cols><sheetData>${data.join('')}</sheetData><autoFilter ref="${range}"/></worksheet>`;
}

const stylesheet = `${xmlHeader}<styleSheet xmlns="${sheetNs}">
  <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
  <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
  <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function relationships(entries: readonly (readonly [type: string, target: string])[]) {
  return `${xmlHeader}<Relationships xmlns="${packageRel}">${entries.map(([type, target], index) =>
    `<Relationship Id="rId${index + 1}" Type="${documentRel}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value;
});

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}

// OOXML is a ZIP package. Small local workbooks use stored entries without compression.
function zip(files: readonly (readonly [name: string, content: string])[]): Uint8Array<ArrayBuffer> {
  let dataLength = 0;
  let directoryLength = 0;
  const entries = files.map(([name, text]) => {
    const nameBytes = encoder.encode(name);
    const content = encoder.encode(text);
    const offset = dataLength;
    dataLength += 30 + nameBytes.length + content.length;
    directoryLength += 46 + nameBytes.length;
    return { nameBytes, content, offset, crc: crc32(content) };
  });
  const bytes = new Uint8Array(dataLength + directoryLength + 22);
  const view = new DataView(bytes.buffer);
  const u16 = (position: number, value: number) => view.setUint16(position, value, true);
  const u32 = (position: number, value: number) => view.setUint32(position, value, true);
  let directoryEntry = dataLength;

  for (const { nameBytes, content, offset, crc } of entries) {
    u32(offset, 0x04034b50);
    u16(offset + 4, 20);
    u16(offset + 10, 0x21);
    u32(offset + 14, crc);
    u32(offset + 18, content.length);
    u32(offset + 22, content.length);
    u16(offset + 26, nameBytes.length);
    bytes.set(nameBytes, offset + 30);
    bytes.set(content, offset + 30 + nameBytes.length);

    u32(directoryEntry, 0x02014b50);
    u16(directoryEntry + 4, 20);
    u16(directoryEntry + 6, 20);
    u16(directoryEntry + 14, 0x21);
    u32(directoryEntry + 16, crc);
    u32(directoryEntry + 20, content.length);
    u32(directoryEntry + 24, content.length);
    u16(directoryEntry + 28, nameBytes.length);
    u32(directoryEntry + 42, offset);
    bytes.set(nameBytes, directoryEntry + 46);
    directoryEntry += 46 + nameBytes.length;
  }

  u32(directoryEntry, 0x06054b50);
  u16(directoryEntry + 8, entries.length);
  u16(directoryEntry + 10, entries.length);
  u32(directoryEntry + 12, directoryLength);
  u32(directoryEntry + 16, dataLength);
  return bytes;
}

export function createPlantWorkbook(sheets: readonly PlantWorkbookSheet[]) {
  const worksheetPaths = sheets.map((_, index) => `worksheets/sheet${index + 1}.xml`);
  const sheetsXml = sheets.map(({ name }, index) => `<sheet name="${xml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`);
  const types = `${xmlHeader}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="${contentType}.sheet.main+xml"/>
    <Override PartName="/xl/styles.xml" ContentType="${contentType}.styles+xml"/>
    ${worksheetPaths.map((path) => `<Override PartName="/xl/${path}" ContentType="${contentType}.worksheet+xml"/>`).join('')}</Types>`;
  return zip([
    ['[Content_Types].xml', types],
    ['_rels/.rels', relationships([['officeDocument', 'xl/workbook.xml']])],
    ['xl/workbook.xml', `${xmlHeader}<workbook xmlns="${sheetNs}" xmlns:r="${documentRel}"><bookViews><workbookView/></bookViews><sheets>${sheetsXml.join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', relationships([...worksheetPaths.map((path) => ['worksheet', path] as const), ['styles', 'styles.xml']])],
    ['xl/styles.xml', stylesheet],
    ...sheets.map((sheet, index) => [`xl/${worksheetPaths[index]}`, worksheet(sheet)] as const),
  ]);
}
