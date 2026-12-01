// The logic block of docs/bootcamp/site/index.html, run in a vm: no DOM, as the page uses it.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const html = readFileSync(resolve(import.meta.dirname, '../docs/bootcamp/site/index.html'), 'utf8');
const source = /<script id="logic">([\s\S]*?)<\/script>/.exec(html)?.[1];
if (!source) throw new Error('logic block not found');
const ctx = vm.createContext({ TextEncoder, TextDecoder, btoa, atob, Date, console });
vm.runInContext(source, ctx);
// `var` and function declarations of the block are properties of the context.
const L = ctx;
// Values built inside the vm have another realm's prototypes: compare through JSON.
const plain = (v) => JSON.parse(JSON.stringify(v));

const ids = (flags) => flags.map((f) => f.id);

describe('suggestModel', () => {
  it('maps the answers to the four models, and to prior work', () => {
    expect(L.suggestModel({ provide: 'si', source: 'bd', hasApi: 'no' })).toBe('completo');
    expect(L.suggestModel({ provide: 'si', source: 'api', apiKind: 'rest' })).toBe('canal');
    expect(L.suggestModel({ provide: 'si', source: 'xroad' })).toBe('xroad');
    expect(L.suggestModel({ provide: 'no' })).toBe('consumidor');
    expect(L.suggestModel({ provide: 'si', source: 'api', apiKind: 'soap' })).toBe(
      'requiere_trabajo_previo',
    );
    expect(L.suggestModel({ provide: 'si', source: 'ninguno' })).toBe('requiere_trabajo_previo');
  });
  it('is undecided until the questions are answered', () => {
    expect(L.suggestModel({})).toBeNull();
    expect(L.suggestModel({ provide: 'si' })).toBeNull();
    expect(L.suggestModel({ provide: 'si', source: 'api' })).toBeNull();
  });
});

describe('evaluate: the traffic light', () => {
  const completo = {
    provide: 'si',
    source: 'bd',
    udp: 'abierto',
    outbound443: 'si',
    os: 'ubuntu',
    serverReady: 'si',
    engine: 'postgresql',
    dbaCanCreateView: 'si',
    keyUnique: 'si',
    sandbox: 'si',
    emailInst: 'si',
    designationAct: 'si',
    legalBasis: 'si',
  };

  it('is clean when everything is answered well', () => {
    const ev = L.evaluate(completo);
    expect(ids(ev.red)).toEqual([]);
    expect(ids(ev.yellow)).toEqual([]);
  });
  it('is red for the survey warning signs', () => {
    expect(ids(L.evaluate({ ...completo, udp: 'bloqueado' }).red)).toContain('udp');
    expect(ids(L.evaluate({ ...completo, os: 'solo_windows', vm: 'no' }).red)).toContain('os');
    expect(ids(L.evaluate({ ...completo, engine: 'oracle', dbOracleOlder: 'si' }).red)).toContain(
      'dbOracleOlder',
    );
    expect(ids(L.evaluate({ ...completo, dbaCanCreateView: 'no' }).red)).toContain(
      'dbaCanCreateView',
    );
    expect(ids(L.evaluate({ ...completo, keyUnique: 'no' }).red)).toContain('keyUnique');
  });
  it('is yellow, never silently green, for "no sé" and for what is not answered', () => {
    for (const field of ['udp', 'os', 'dbaCanCreateView', 'keyUnique']) {
      const ev = L.evaluate({ ...completo, [field]: 'nose' });
      expect(ids(ev.yellow), field).toContain(field);
      expect(ids(ev.red), field).not.toContain(field);
    }
    const { udp: _udp, ...unanswered } = completo;
    expect(ids(L.evaluate(unanswered).yellow)).toContain('udp');
    expect(ids(L.evaluate({ ...completo, os: 'solo_windows' }).yellow)).toContain('os');
  });
  it('flags a canal without an OpenAPI or without operationId as yellow', () => {
    const canal = {
      provide: 'si',
      source: 'api',
      apiKind: 'rest',
      udp: 'abierto',
      outbound443: 'si',
      os: 'ubuntu',
      serverReady: 'si',
      sandbox: 'si',
      emailInst: 'si',
      designationAct: 'si',
      legalBasis: 'si',
    };
    expect(ids(L.evaluate({ ...canal, hasOpenApi: 'no' }).yellow)).toContain('hasOpenApi');
    expect(ids(L.evaluate({ ...canal, hasOpenApi: 'si', operationIds: 'no' }).yellow)).toContain(
      'operationIds',
    );
    expect(
      ids(L.evaluate({ ...canal, hasOpenApi: 'si', operationIds: 'si', openapiErrors: 3 }).yellow),
    ).toContain('openapiErrors');
  });
  it('X-Road with SOAP services is red', () => {
    const ev = L.evaluate({
      provide: 'si',
      source: 'xroad',
      xroadMember: 'si',
      xroadRest: 'no',
      xroadTest: 'si',
    });
    expect(ids(ev.red)).toContain('xroadRest');
  });
  it('a consumer needs mTLS, and a provider that also consumes gets the consumer list', () => {
    expect(ids(L.evaluate({ provide: 'no', mtls: 'no' }).red)).toContain('mtls');
    const both = L.evaluate({ provide: 'si', source: 'bd', consume: 'si', mtls: 'no' });
    expect(both.extra.length).toBeGreaterThan(0);
    expect(ids(both.red)).toContain('mtls');
  });
  it('prior work lists what is missing, SOAP first', () => {
    const ev = L.evaluate({ provide: 'si', source: 'api', apiKind: 'soap' });
    expect(ev.model).toBe('requiere_trabajo_previo');
    expect(ev.requirements[0]).toMatch(/REST/);
  });
});

describe('requirements per model', () => {
  it('completo lists the tested engines exactly', () => {
    const text = L.MODELS.completo.requirements.join(' ');
    for (const s of [
      'Oracle 11g XE, 21c XE y 23ai',
      'SQL Server 2019',
      'PostgreSQL 17',
      'MySQL 8.4',
      'UDP 51820',
      'Ubuntu Server 22.04 o 24.04',
    ])
      expect(text).toContain(s);
  });
  it('canal asks for operationId, local refs and no identifiers in the query string', () => {
    const text = L.MODELS.canal.requirements.join(' ');
    for (const s of ['operationId', '$ref locales', 'query string', 'x-den-data-subject'])
      expect(text).toContain(s);
  });
  it('no model offers a directly exposed API', () => {
    const all = JSON.stringify(plain(L.MODELS));
    expect(all).not.toMatch(/API directa|directamente expuesta|sin nodo/i);
  });
  it('xroad is presented as exploratory', () => {
    expect(L.MODELS.xroad.label).toMatch(/exploratorio/i);
  });
});

describe('response code', () => {
  const answers = {
    entidad: 'Ministerio de Salud y Protección Social',
    responsable: 'Ana Pérez',
    provide: 'si',
    source: 'bd',
    useCase: 'Consulta de afiliación <b>x</b> ñ',
  };

  it('round-trips, including accents and markup', () => {
    const r = L.decodeCode(L.encodeAnswers(answers, '2026-12-01T08:00:00Z'));
    expect(r.ok).toBe(true);
    expect(plain(r.answers)).toEqual(answers);
  });
  it('survives spaces, line breaks and chat noise around it', () => {
    const code = L.encodeAnswers(answers);
    const wrapped = code.replace(/(.{20})/g, '$1\n');
    expect(L.decodeCode(`  Juan: ${wrapped}  \n`).ok).toBe(true);
  });
  it('rejects a malformed or foreign-version code in Spanish', () => {
    for (const bad of ['xyz', '', 'DEN1.@@@~', 'DEN1.e30~']) {
      const r = L.decodeCode(bad);
      expect(r.ok, bad).toBe(false);
      expect(r.error).toMatch(/código|versión/i);
    }
    const v2 = 'DEN1.' + Buffer.from(JSON.stringify({ v: 2, a: {} })).toString('base64url') + '~';
    expect(L.decodeCode(v2).error).toMatch(/otra versión/);
  });
});

describe('mergeResponses', () => {
  const code = (a) => L.encodeAnswers(a);
  const a1 = { entidad: 'Registraduría', provide: 'no' };
  const a2 = { entidad: 'Ministerio de Salud', provide: 'si', source: 'bd' };

  it('adds several codes pasted together, wrapped or not', () => {
    const r = L.mergeResponses([], `${code(a1)}\n\n${code(a2).replace(/(.{15})/g, '$1\n')}`);
    expect(r.added).toBe(2);
    expect(r.errors).toEqual([]);
  });
  it('replaces the row of the same entity, ignoring case and accents', () => {
    const first = L.mergeResponses([], code({ entidad: 'Registraduría', provide: 'no' }));
    const second = L.mergeResponses(
      first.rows,
      code({ entidad: 'REGISTRADURIA', provide: 'si', source: 'bd' }),
    );
    expect(second.updated).toBe(1);
    expect(second.rows.length).toBe(1);
    expect(second.rows[0].model).toBe('completo');
  });
  it('reports a bad code and still takes the good ones', () => {
    const r = L.mergeResponses([], `DEN1.@@@~ ${code(a1)}`);
    expect(r.added).toBe(1);
    expect(r.errors.length).toBe(1);
  });
  it('says so when there is no code in the text', () => {
    expect(L.mergeResponses([], 'hola').errors[0]).toMatch(/ningún código/);
  });
  it('refuses a code without the entity name', () => {
    expect(L.mergeResponses([], code({ provide: 'no' })).errors[0]).toMatch(/nombre de la entidad/);
  });
});

describe('buildSubmission', () => {
  it('sends the same fields to both channels, flags as their texts, and caps the names', () => {
    const a = {
      provide: 'si',
      source: 'bd',
      entidad: 'E'.repeat(500),
      responsable: 'Ana',
      udp: 'bloqueado',
    };
    const ev = L.evaluate(a);
    const s = plain(L.buildSubmission(a, ev, 'DEN1.x~', '2026-12-01T08:00:00Z'));
    expect(s.entidad.length).toBe(200);
    expect(s.modelo).toBe(ev.label);
    expect(s.bloqueos.some((t) => /UDP 51820/.test(t))).toBe(true);
    expect(s.porConfirmar.length).toBe(ev.yellow.length);
    expect(s.codigo).toBe('DEN1.x~');
    expect(s.enviado).toBe('2026-12-01T08:00:00Z');
  });
});

describe('csvCell', () => {
  it('quotes, doubles quotes, and defuses what a spreadsheet would run as a formula', () => {
    expect(L.csvCell('Ministerio "X"')).toBe('"Ministerio ""X"""');
    expect(L.csvCell(null)).toBe('""');
    const evil = [
      '=HYPERLINK("http://x")',
      '+1+1',
      '-2+3',
      '@SUM(A1)',
      String.fromCharCode(9) + 'cmd',
      String.fromCharCode(13) + 'cmd',
    ];
    for (const value of evil) expect(L.csvCell(value), value).toMatch(/^"'/);
    expect(L.csvCell('Salud')).toBe('"Salud"');
  });
});

describe('OpenAPI quick check', () => {
  const ok = {
    openapi: '3.0.3',
    info: { title: 't', version: '1' },
    paths: {
      '/personas/{documento}': {
        get: {
          operationId: 'consultarPersona',
          'x-den-data-subject': 'path',
          parameters: [{ name: 'documento', in: 'path', required: true }],
          responses: { 200: { description: 'ok' } },
        },
      },
    },
  };
  const codes = (r) => r.errors.map((e) => e.code);

  it('passes a good contract', () => {
    expect(codes(L.checkOpenApi(ok))).toEqual([]);
  });
  it('flags a missing and a duplicated operationId, naming both places', () => {
    const noId = structuredClone(ok);
    delete noId.paths['/personas/{documento}'].get.operationId;
    expect(codes(L.checkOpenApi(noId))).toContain('operation-operationId');
    const dup = structuredClone(ok);
    dup.paths['/otra'] = {
      get: { operationId: 'consultarPersona', responses: { 200: { description: 'ok' } } },
    };
    const r = L.checkOpenApi(dup);
    const e = r.errors.find((x) => x.code === 'operation-operationId-unique');
    expect(e.text).toContain('/personas/{documento}');
  });
  it('flags identifiers in the query string and not ordinary parameters', () => {
    for (const name of ['documento', 'numeroDocumento', 'id', 'doc_number']) {
      const s = structuredClone(ok);
      s.paths['/q'] = {
        get: {
          operationId: 'q' + name,
          parameters: [{ name, in: 'query' }],
          responses: { 200: { description: 'ok' } },
        },
      };
      expect(codes(L.checkOpenApi(s)), name).toContain('den-no-id-in-query');
    }
    const s = structuredClone(ok);
    s.paths['/q'] = {
      get: {
        operationId: 'list',
        parameters: [{ name: 'page', in: 'query' }],
        responses: { 200: { description: 'ok' } },
      },
    };
    expect(codes(L.checkOpenApi(s))).not.toContain('den-no-id-in-query');
  });
  it('flags external refs and accepts local ones', () => {
    const ext = structuredClone(ok);
    ext.paths['/personas/{documento}'].get.responses[200] = { $ref: 'https://x.example/y.json' };
    expect(codes(L.checkOpenApi(ext))).toContain('den-no-external-ref');
    const local = structuredClone(ok);
    local.paths['/personas/{documento}'].get.responses[200] = { $ref: '#/components/responses/Ok' };
    expect(codes(L.checkOpenApi(local))).not.toContain('den-no-external-ref');
  });
  it('flags a missing success response, path traversal and a non-3.x document', () => {
    const s = structuredClone(ok);
    s.paths['/personas/{documento}'].get.responses = { 404: { description: 'x' } };
    expect(codes(L.checkOpenApi(s))).toContain('operation-success-response');
    const t = structuredClone(ok);
    t.paths['/a/../b'] = { get: { operationId: 'b', responses: { 200: { description: 'ok' } } } };
    expect(codes(L.checkOpenApi(t))).toContain('den-path-traversal');
    expect(codes(L.checkOpenApi({ ...ok, openapi: '2.0' }))).toContain('den-openapi-3');
  });
  it('warns about the data subject when an identifier travels in the path and none is declared', () => {
    const s = structuredClone(ok);
    delete s.paths['/personas/{documento}'].get['x-den-data-subject'];
    expect(L.checkOpenApi(s).warnings.map((w) => w.code)).toContain('x-den-data-subject');
  });
  it('parses JSON, refuses empty, huge and non-object text', () => {
    expect(L.parseSpecText(JSON.stringify(ok)).ok).toBe(true);
    expect(L.parseSpecText('').ok).toBe(false);
    expect(L.parseSpecText('x'.repeat(6_000_000)).error).toMatch(/grande/);
    expect(L.parseSpecText('[1,2]').ok).toBe(false);
    expect(L.parseSpecText('openapi: 3.0.0').error).toMatch(/YAML/);
    const yaml = { load: (t) => ({ openapi: t.split(': ')[1] }) };
    expect(L.parseSpecText('openapi: 3.0.0', yaml).ok).toBe(true);
  });
});
