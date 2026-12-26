#!/usr/bin/env node
import { text } from 'node:stream/consumers';
import { readFile, writeFile } from 'node:fs/promises';
import { renderHtml } from './index.mjs';

function parse(text) {
  try {
    return [JSON.parse(text)];
  } catch {
    const records = [];
    for (const line of text.split(/\r?\n/)) {
      const json = line.trim().replace(/^(Candidate parity|Resident benchmarks|Forecast parity)\s+/, '');
      if (json.startsWith('{')) records.push(JSON.parse(json));
    }
    if (!records.length) throw Error();
    return records;
  }
}

const args = process.argv.slice(2);
if (args[0] === '--help' || !args.length) {
  console.log('node tools/visualizations/cli.mjs [-o 新文件.html] 报告.json [稳定性日志 WebGPU日志 ...]');
  if (!args.length) process.exitCode = 1;
} else {
  try {
    const output = args[0] === '-o' ? args.splice(0, 2)[1] : null;
    const reports = [];
    for (const file of args) reports.push(...parse(file === '-' ? await text(process.stdin) : await readFile(file, 'utf8')));
    const html = renderHtml(reports);
    if (output) await writeFile(output, html, { flag: 'wx' });
    else process.stdout.write(html);
  } catch (error) {
    console.error(error.code === 'EEXIST' ? '输出文件已存在' : '无法读取报告、解析诊断数据或写入输出');
    process.exitCode = 1;
  }
}
