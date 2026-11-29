// Usage: node scripts/generate-image-batch.mjs <jobs.json> <output-dir> [--model=MODEL] [--concurrency=3] [--check]
// The manifest is an array of { file, prompt, references?, size?, quality?, complexity? }.
// Reference paths resolve relative to the manifest. Each job makes one billable API request.
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { parseArgs, parseEnv } from 'node:util';

const defaultModel = 'gpt-image-2.6-flare';
const api = 'https://api.openai.com/v1/images';
const mediaTypes = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const levels = ['low', 'medium', 'high'];

async function readJobs(manifest, output, model) {
  const declarations = JSON.parse(await readFile(manifest, 'utf8'));
  if (!Array.isArray(declarations) || declarations.length === 0) throw Error('The manifest must contain a nonempty array of jobs.');
  const names = new Set();
  return Promise.all(declarations.map(async (job, index) => {
    if (!job || typeof job.file !== 'string' || !/^[\w-]+\.png$/.test(job.file) ||
        typeof job.prompt !== 'string' || !job.prompt.trim()) {
      throw Error(`Job ${index + 1} needs a unique PNG filename and prompt.`);
    }
    if (names.has(job.file)) throw Error(`Duplicate filename ${job.file}.`);
    names.add(job.file);
    const { references = [], size = '1280x720', quality = 'low', complexity = 'low' } = job;
    if (!Array.isArray(references) || references.length > 16 || !levels.includes(quality) ||
        !levels.includes(complexity) || !/^(auto|\d+x\d+)$/.test(size)) {
      throw Error(`Invalid render settings for ${job.file}.`);
    }
    const images = await Promise.all(references.map(async reference => {
      const file = path.resolve(path.dirname(manifest), reference);
      const type = mediaTypes[path.extname(file).toLowerCase()];
      if (!type || !(await stat(file)).isFile()) throw Error(`Invalid reference image for ${job.file}: ${reference}`);
      return { file, type };
    }));
    return { file: path.join(output, job.file), images, args: { model, prompt: job.prompt, size, quality, complexity, n: 1, output_format: 'png' } };
  }));
}

async function render(job, key) {
  const headers = { Authorization: `Bearer ${key}` };
  let body;
  if (job.images.length) {
    body = new FormData();
    for (const [name, value] of Object.entries(job.args)) body.append(name, String(value));
    for (const image of job.images) {
      body.append('image[]', new Blob([await readFile(image.file)], { type: image.type }), path.basename(image.file));
    }
  } else {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(job.args);
  }
  const endpoint = job.images.length ? 'edits' : 'generations';
  const response = await fetch(`${api}/${endpoint}`, { method: 'POST', headers, body, signal: AbortSignal.timeout(300_000) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const rawCode = result.error?.code ?? result.error?.type;
    const code = typeof rawCode === 'string' && /^[a-z0-9_-]{1,80}$/i.test(rawCode) ? ` (${rawCode})` : '';
    throw Error(`OpenAI returned HTTP ${response.status}${code}.`);
  }
  const bytes = Buffer.from(result.data?.[0]?.b64_json ?? '', 'base64');
  if (!bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) throw Error('The response did not contain a PNG.');
  await writeFile(job.file, bytes, { flag: 'wx' });
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      model: { type: 'string', default: defaultModel }, concurrency: { type: 'string', default: '3' }, check: { type: 'boolean' },
    },
  });
  const concurrency = Number(values.concurrency);
  if (positionals.length !== 2 || !Number.isSafeInteger(concurrency) || concurrency < 1) {
    throw Error('Usage: node scripts/generate-image-batch.mjs <jobs.json> <output-dir> [--model=MODEL] [--concurrency=3] [--check]');
  }
  const { model } = values;
  if (![defaultModel, 'gpt-image-2.6-sunburst'].includes(model)) throw Error('Choose GPT Image 2.6 Flare or Sunburst.');
  const [manifest, output] = positionals.map(item => path.resolve(item));
  const jobs = await readJobs(manifest, output, model);
  if (values.check) {
    for (const job of jobs) console.log(`${job.file} · ${job.args.size} · ${job.images.length} references`);
    console.log(`${jobs.length} jobs · ${model} · concurrency ${concurrency}`);
    return;
  }

  const configFile = path.join(homedir(), '.config', 'phi102-presentation', '.env');
  const config = await readFile(configFile, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const key = (parseEnv(config).OPENAI_API_KEY || process.env.OPENAI_API_KEY || '').trim();
  if (!key || /\s/.test(key)) throw Error('Set OPENAI_API_KEY in the private PHI 102 environment file or shell.');
  await mkdir(output, { recursive: true });
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      try {
        const existing = await stat(job.file).catch(error => {
          if (error.code === 'ENOENT') return null;
          throw error;
        });
        if (existing) {
          console.log(`Skipped existing ${job.file}`);
          continue;
        }
        const start = performance.now();
        console.log(`Started ${path.basename(job.file)}`);
        await render(job, key);
        console.log(`Saved ${job.file} (${((performance.now() - start) / 1000).toFixed(1)}s)`);
      } catch (error) {
        console.error(`${path.basename(job.file)}: ${error.message}`);
        process.exitCode = 1;
      }
    }
  }));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
