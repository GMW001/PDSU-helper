'use strict';
/**
 * 语料（fixture）公共逻辑：加载 / 计算解析结果 / 比对。
 * 被 _探针/fixtures-selftest.js（门禁）和 tools/record-fixture.js（录制）共用。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const llm = require('../lib/llm');
const core = require('../lib/ojcore');

const FIX_DIR = path.join(__dirname, '..', '_探针', 'fixtures');

/** 参与断言的字段（expect.json 里出现哪个就比哪个） */
const FIELDS = ['formatMode', 'formatVia', 'blanks', 'marker', 'markerStyle', 'samples', 'missingFuncs', 'submitBodySha'];

function listFixtures() {
  if (!fs.existsSync(FIX_DIR)) return [];
  return fs.readdirSync(FIX_DIR)
    .filter(d => fs.statSync(path.join(FIX_DIR, d)).isDirectory())
    .sort();
}

function readFile(dir, name, fallback) {
  const p = path.join(FIX_DIR, dir, name);
  if (!fs.existsSync(p)) {
    if (fallback !== undefined) return fallback;
    throw new Error(`缺少 ${dir}/${name}`);
  }
  return fs.readFileSync(p, 'utf8');
}

function sha256(s) {
  return crypto.createHash('sha256').update(String(s || ''), 'utf8').digest('hex');
}

function mockLlm(formatAnswer) {
  const ans = Object.assign({ mode: 'full' }, formatAnswer || {});
  return {
    baseUrl: 'mock://fixture',
    model: 'fixture',
    async chat() { return { text: JSON.stringify(ans), code: '', usage: {}, finishReason: 'stop' }; },
    async chatStream(req, onDelta) {
      const r = await this.chat(req);
      if (onDelta) onDelta(r.text);
      return r;
    },
  };
}

/** 跑一份语料，返回实际解析结果 */
async function compute(id) {
  const dir = path.join(FIX_DIR, id);
  const stmt = readFile(id, 'statement.txt', '');
  const model = readFile(id, 'model-output.txt', '');
  const tpl = readFile(id, 'template.txt', '');
  const fmtAnswer = JSON.parse(readFile(id, 'llm-format.json', '{"mode":"full"}'));
  const proto = llm.detectFillProtocol(stmt);
  const fmt = await llm.analyzeSubmissionFormat(stmt, { llmClient: mockLlm(fmtAnswer), template: tpl });
  const prepared = core.fillifySource(model, fmt.mode);
  const samples = llm.extractSamples(stmt);
  const missing = tpl ? llm.missingFuncDefs(tpl, model) : [];
  return {
    formatMode: fmt.mode,
    formatVia: fmt.via || '',
    blanks: proto.blanks,
    marker: proto.token || '',
    markerStyle: proto.style || '',
    samples,
    missingFuncs: missing,
    submitBody: prepared.source,
    submitBodySha: sha256(prepared.source),
  };
}

const stable = v => JSON.stringify(v === undefined ? null : v);

/** 比对 expect 与 actual，返回差异描述数组 */
function compare(expect, actual) {
  const diffs = [];
  for (const k of Object.keys(expect)) {
    if (!FIELDS.includes(k)) continue;
    if (stable(expect[k]) !== stable(actual[k])) {
      diffs.push(`${k}: 期望 ${stable(expect[k])} / 实际 ${stable(actual[k])}`);
    }
  }
  return diffs;
}

function loadMeta(id) {
  try { return JSON.parse(readFile(id, 'meta.json', '{}')); } catch (e) { return {}; }
}

function loadExpect(id) {
  const p = path.join(FIX_DIR, id, 'expect.json');
  if (!fs.existsSync(p)) return null;
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; }
}

function writeExpect(id, actual) {
  const out = {};
  for (const k of FIELDS) out[k] = actual[k];
  out.recordedAt = new Date().toISOString();
  fs.writeFileSync(path.join(FIX_DIR, id, 'expect.json'), JSON.stringify(out, null, 2), 'utf8');
  return out;
}

module.exports = { FIX_DIR, FIELDS, listFixtures, compute, compare, loadMeta, loadExpect, writeExpect, sha256, stable };
