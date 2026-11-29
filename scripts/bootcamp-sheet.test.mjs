// docs/bootcamp/sheet/Code.gs, run in a vm against a fake spreadsheet: what the operator's script
// does with what the intake page sends.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const html = readFileSync(resolve(import.meta.dirname, '../docs/bootcamp/site/index.html'), 'utf8');
const source = readFileSync(resolve(import.meta.dirname, '../docs/bootcamp/sheet/Code.gs'), 'utf8');

/** A spreadsheet with one sheet: a grid of rows, and the number formats it was asked for. */
function setup({ token = 'secret' } = {}) {
  const grid = [];
  const formats = [];
  const range = (row, col, nRows, nCols) => ({
    getValues: () =>
      Array.from({ length: nRows }, (_, i) =>
        (grid[row - 1 + i] ?? []).slice(col - 1, col - 1 + nCols),
      ),
    setNumberFormat(f) {
      formats.push(f);
      return this;
    },
    setValues(values) {
      values.forEach((v, i) => {
        grid[row - 1 + i] = v.slice();
      });
      return this;
    },
    setFontWeight() {
      return this;
    },
  });
  const sheet = { getLastRow: () => grid.length, getRange: range, setFrozenRows() {} };
  const ctx = vm.createContext({
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({ getSheetByName: () => sheet, insertSheet: () => sheet }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => token }) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text) => ({
        text,
        setMimeType() {
          return this;
        },
      }),
    },
    Date,
    JSON,
    String,
    Array,
  });
  vm.runInContext(source, ctx);
  const post = (payload, t = 'secret') => {
    const out = ctx.doPost({
      parameter: { t },
      postData: { contents: typeof payload === 'string' ? payload : JSON.stringify(payload) },
    });
    return JSON.parse(out.text);
  };
  return { grid, formats, post, ctx };
}

const base = {
  entidad: 'Ministerio de Salud',
  responsable: 'Ana',
  contacto: 'ana@salud.example',
  modelo: 'Completo',
  bloqueos: ['UDP bloqueado'],
  porConfirmar: ['a', 'b'],
  codigo: 'DEN1.x~',
};

describe('bootcamp sheet script', () => {
  it('writes the header once and one row per entity', () => {
    const { grid, post } = setup();
    expect(post(base)).toEqual({ ok: true, action: 'added' });
    expect(grid[0]).toEqual([
      'recibido',
      'entidad',
      'responsable',
      'contacto',
      'modelo',
      'bloqueos',
      'por_confirmar',
      'codigo',
    ]);
    expect(grid[1].slice(1)).toEqual([
      'Ministerio de Salud',
      'Ana',
      'ana@salud.example',
      'Completo',
      'UDP bloqueado',
      'a | b',
      'DEN1.x~',
    ]);
    expect(grid.length).toBe(2);
  });

  it('replaces the row of the same entity, whatever its case or accents', () => {
    const { grid, post } = setup();
    post(base);
    post({ ...base, entidad: 'MINISTERIO DE SALUD', modelo: 'Canal' });
    expect(grid.length).toBe(2);
    expect(post({ ...base, entidad: 'Otra entidad' })).toEqual({ ok: true, action: 'added' });
    expect(grid.length).toBe(3);
    expect(grid[1][4]).toBe('Canal');
  });

  it('refuses a wrong or missing token, and writes nothing', () => {
    const { grid, post } = setup();
    expect(post(base, 'wrong')).toEqual({ ok: false, error: 'token' });
    expect(post(base, null)).toEqual({ ok: false, error: 'token' });
    expect(grid.length).toBe(0);
    const noToken = setup({ token: null });
    expect(noToken.post(base)).toEqual({ ok: false, error: 'token' });
  });

  it('refuses a payload that is not JSON or has no entity name', () => {
    const { grid, post } = setup();
    expect(post('not json')).toEqual({ ok: false, error: 'payload' });
    expect(post({ ...base, entidad: '   ' })).toEqual({ ok: false, error: 'payload' });
    expect(post({ responsable: 'x' })).toEqual({ ok: false, error: 'payload' });
    expect(grid.length).toBe(0);
  });

  it('writes as text, so a name that starts with = is not a formula', () => {
    const { formats, grid, post } = setup();
    post({ ...base, entidad: '=HYPERLINK("http://x","click")' });
    expect(formats.every((f) => f === '@')).toBe(true);
    expect(grid[1][1]).toBe('=HYPERLINK("http://x","click")');
  });

  it('caps what one cell can hold', () => {
    const { grid, post } = setup();
    post({ ...base, codigo: 'x'.repeat(60000), porConfirmar: Array(5000).fill('texto largo') });
    expect(grid[1][7].length).toBe(5000);
    expect(grid[1][6].length).toBe(5000);
  });

  it('stops adding entities past the cap, but still updates the ones it has', () => {
    const { grid, post } = setup();
    post(base);
    for (let i = 0; i < 499; i++) grid.push(['t', `fila ${i}`, '', '', '', '', '', '']);
    expect(post({ ...base, entidad: 'Nueva' })).toEqual({ ok: false, error: 'full' });
    expect(post({ ...base, modelo: 'Canal' })).toEqual({ ok: true, action: 'updated' });
  });

  it('identifies an entity the same way the page does', () => {
    const start = html.indexOf('<script id="logic">') + '<script id="logic">'.length;
    const logic = html.slice(start, html.indexOf('</script>', start));
    const page = vm.createContext({ TextEncoder, TextDecoder, btoa, atob, Date });
    vm.runInContext(logic, page);
    const { ctx } = setup();
    for (const name of [
      'Ministerio de Salud',
      'REGISTRADURÍA  Nacional',
      'Agencia (AND) — Digital',
      ' ñandú ',
      '',
    ]) {
      expect(ctx.key_(name), name).toBe(page.entityKey(name));
    }
  });

  it('answers a GET with a harmless status, never rows', () => {
    const { ctx } = setup();
    expect(JSON.parse(ctx.doGet().text)).toEqual({ ok: true, service: 'den-intake' });
  });
});
