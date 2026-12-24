import { zipSync, strToU8 } from 'fflate'
type Tables = Record<string, any[][]>
function xml(v: unknown) {
  return String(v ?? '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
export function csv(rows: any[][]) {
  return (
    '\uFEFF' +
    rows
      .map((row) =>
        row
          .map((v) => {
            let s = String(v ?? '')
            if (typeof v !== 'number' && /^[\s\u0000]*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s
            return '"' + s.replaceAll('"', '""') + '"'
          })
          .join(','),
      )
      .join('\r\n')
  )
}
export function workbook(tables: Tables) {
  const files: Record<string, Uint8Array> = {}
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    pkg = 'http://schemas.openxmlformats.org/package/2006/relationships'
  function put(path: string, body: string) {
    files[path] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + body)
  }
  let types = '',
    links = '',
    sheets = ''
  Object.entries(tables).forEach(([name, rows], i) => {
    const n = i + 1,
      path = 'worksheets/sheet' + n + '.xml'
    types +=
      '<Override PartName="/xl/' +
      path +
      '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    links += '<Relationship Id="rId' + n + '" Type="' + rel + '/worksheet" Target="' + path + '"/>'
    sheets += '<sheet name="' + xml(name) + '" sheetId="' + n + '" r:id="rId' + n + '"/>'
    put(
      'xl/' + path,
      '<worksheet xmlns="' +
        main +
        '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="16" width="25" customWidth="1"/></cols><sheetData>' +
        rows
          .map(
            (r, j) =>
              '<row r="' +
              (j + 1) +
              '">' +
              r
                .map((v) =>
                  typeof v === 'number'
                    ? '<c><v>' + v + '</v></c>'
                    : '<c t="inlineStr"><is><t xml:space="preserve">' + xml(v) + '</t></is></c>',
                )
                .join('') +
              '</row>',
          )
          .join('') +
        '</sheetData></worksheet>',
    )
  })
  put(
    '[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      types +
      '</Types>',
  )
  put(
    '_rels/.rels',
    '<Relationships xmlns="' +
      pkg +
      '"><Relationship Id="rId1" Type="' +
      rel +
      '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  )
  put(
    'xl/workbook.xml',
    '<workbook xmlns="' + main + '" xmlns:r="' + rel + '"><sheets>' + sheets + '</sheets></workbook>',
  )
  put('xl/_rels/workbook.xml.rels', '<Relationships xmlns="' + pkg + '">' + links + '</Relationships>')
  return zipSync(files)
}
export function saveReport(tables: Tables, name: string, excel: boolean, range: string) {
  const file = excel
    ? new Blob([new Uint8Array(workbook(tables))], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
    : new Blob([csv(tables[name])], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = (excel ? 'Verdant reports' : name) + ' ' + range + (excel ? '.xlsx' : '.csv')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
