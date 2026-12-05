#!/usr/bin/env node
/**
 * Conservatively measure the exact UTF-8 size of the workflow_dispatch JSON
 * that gh workflow run will encode from our explicitly named -f fields.
 * A safety margin below GitHub's 65,535-character total limit accounts for
 * CLI representation differences. No API call or prompt content is logged.
 */
import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
if (argv[0] !== 'workflow'
    || argv[1] !== 'run'
    || !/^cdx-(develop|design)\.yml$/.test(argv[2] ?? '')) {
  throw new Error('Expected canonical CDX workflow arguments.');
}
let ref = null;
let stdinField = null;
let jsonOutput = false;
const inputs = {};
for (let i = 3; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === '--json-output') {
    if (jsonOutput) throw new Error('Duplicate JSON output flag.');
    jsonOutput = true;
  }
  else if (arg === '--stdin-field') {
    if (stdinField !== null) throw new Error('Duplicate stdin field.');
    stdinField = argv[++i];
    if (stdinField !== 'patch_gzip_base64') throw new Error('Unexpected stdin field.');
  }
  else if (arg === '--ref') {
    if (ref !== null) throw new Error('Duplicate workflow ref.');
    ref = argv[++i];
  }
  else if (arg === '-f') {
    const field = argv[++i] ?? '';
    const separator = field.indexOf('=');
    if (separator < 1) throw new Error('Expected key=value input.');
    const key = field.slice(0, separator);
    if (Object.hasOwn(inputs, key)) throw new Error('Duplicate input field: ' + key);
    inputs[key] = field.slice(separator + 1);
  }
  else {
    throw new Error('Unexpected workflow argument: ' + arg);
  }
}
if (!ref) throw new Error('A workflow ref is required.');
if (stdinField !== null) {
  if (Object.hasOwn(inputs, stdinField)) throw new Error('Duplicate input field: ' + stdinField);
  inputs[stdinField] = readFileSync(0, 'utf8');
}
const size = Buffer.byteLength(JSON.stringify({ ref, inputs }), 'utf8');
if (jsonOutput) {
  if (size > 60000) throw new Error('Workflow inputs exceed the safe limit.');
  process.stdout.write(JSON.stringify(inputs));
} else {
  process.stdout.write(String(size));
}
