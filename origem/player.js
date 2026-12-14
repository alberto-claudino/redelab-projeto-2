'use strict';

const byId = id => document.getElementById(id);
const edgeButton = byId('edge');
const originButton = byId('origin');
const validateButton = byId('validate');
const resetButton = byId('reset');
const exportButton = byId('export');
const video = byId('video');
const instructions = byId('instructions');
const isEdge = location.protocol === 'https:' && location.port === '8443';
const isHttp = ['http:', 'https:'].includes(location.protocol);
const formatNumber = new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 1});
const records = [];
const initialHint = 'Clique duas vezes em “Baixar via CDN” em até 60 segundos para testar o cache.';
const directHint = 'Origem disponível. Abra o player na borda HTTPS (porta 8443) para rodar os testes de CDN.';
const offlineHint = 'Inicie o laboratório para medir downloads. O Simulador DNS pode ser aberto diretamente.';
let trial = '';
let modified = null;
let mediaUrl = null;
let busy = false;

function updateButtons() {
  edgeButton.disabled = busy || !isEdge;
  originButton.disabled = busy || !isHttp;
  validateButton.disabled = busy || !isEdge || !modified;
  resetButton.disabled = busy || !isHttp;
  exportButton.disabled = busy || !records.length;
}

function renderHeaders(headers) {
  const rows = Array.from(headers, ([name, value]) => {
    const row = document.createElement('div');
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = name;
    detail.textContent = value;
    row.append(term, detail);
    return row;
  });
  byId('headers').replaceChildren(...rows);
  byId('empty-headers').hidden = rows.length > 0;
}

function addRecord(scenario, status, elapsed, networkBytes) {
  const record = {
    time: new Date().toLocaleTimeString('pt-BR'),
    scenario,
    status,
    elapsed,
    networkBytes
  };
  if (!records.length) byId('history').replaceChildren();
  records.push(record);
  const row = byId('history').insertRow(0);
  const network = networkBytes === null ? '—' : formatNumber.format(networkBytes);
  for (const value of [record.time, scenario, status, formatNumber.format(elapsed) + ' ms', network]) {
    row.insertCell().textContent = value;
  }
}

function classify(mode, response, timing) {
  if (response.status === 304) return ['304 · REVALIDADO', 'good', 'A origem confirmou que o vídeo continua igual. A reprodução mantém a cópia carregada.'];
  if (mode === 'validate') return ['200 · ATUALIZADO', 'warn', 'A origem devolveu o conteúdo completo após a consulta condicional.'];
  if (mode === 'origin') return ['ORIGEM', '', 'Download concluído no servidor de origem, com o cache local desativado para este teste.'];
  if (timing?.deliveryType === 'cache' || (timing?.transferSize === 0 && timing.encodedBodySize > 0)) {
    return ['CACHE HIT', 'good', 'O navegador reutilizou o vídeo em cache. Confira o DevTools e a ausência de um novo GET no loopback.'];
  }
  if (timing?.responseStatus === 304 || (timing?.transferSize > 0 && timing.encodedBodySize > 0 && timing.transferSize < timing.encodedBodySize)) {
    return ['REVALIDAÇÃO HTTP', 'good', 'A medição indica consulta à rede com reaproveitamento do vídeo pelo navegador. Confira a resposta na captura.'];
  }
  if (timing?.transferSize > 0) return ['CACHE MISS', 'warn', 'O vídeo veio pela rede. Repita o teste em até 60 segundos para verificar o HIT.'];
  return ['CACHE INDETERMINADO', 'warn', 'Confira a coluna de tamanho no DevTools para identificar a origem da resposta.'];
}

async function measure(mode) {
  if (busy) return;
  busy = true;
  updateButtons();
  instructions.textContent = 'Medindo a requisição do vídeo…';
  const path = mode === 'origin' && isEdge ? 'origem/aula.mp4' : 'aula.mp4';
  const url = new URL(path, location.href);
  if (trial) url.searchParams.set('ensaio', trial);
  const options = {cache: mode === 'edge' ? 'default' : 'no-store'};
  if (mode === 'validate') options.headers = {'If-Modified-Since': modified};
  const start = performance.now();
  byId('status').textContent = '—';
  renderHeaders(new Headers());
  try {
    const response = await fetch(url, options);
    renderHeaders(response.headers);
    byId('status').textContent = String(response.status);
    if (!response.ok && response.status !== 304) {
      await response.body?.cancel();
      throw new Error('HTTP ' + response.status + ' ao baixar o vídeo.');
    }
    const body = await response.blob();
    const elapsed = performance.now() - start;
    const timing = performance.getEntriesByName(url.href, 'resource').filter(entry => entry.startTime >= start).at(-1);
    const [label, tone, hint] = classify(mode, response, timing);
    byId('duration').textContent = formatNumber.format(elapsed) + ' ms';
    byId('payload').textContent = formatNumber.format(body.size / 1024) + ' KiB';
    byId('result').textContent = label;
    byId('result').dataset.tone = tone;
    instructions.textContent = hint;
    addRecord(label, response.status, elapsed, timing?.transferSize ?? null);

    if (response.status === 200) {
      if (mode !== 'origin') modified = response.headers.get('last-modified');
      const oldUrl = mediaUrl;
      mediaUrl = URL.createObjectURL(body);
      video.src = mediaUrl;
      if (oldUrl) URL.revokeObjectURL(oldUrl);
    }
  } catch (error) {
    byId('duration').textContent = formatNumber.format(performance.now() - start) + ' ms';
    byId('payload').textContent = '—';
    byId('result').textContent = 'FALHA';
    byId('result').dataset.tone = 'warn';
    instructions.textContent = error.message + ' Verifique a origem na porta 8000 e a configuração da borda.';
  } finally {
    busy = false;
    updateButtons();
  }
}

edgeButton.addEventListener('click', () => measure('edge'));
originButton.addEventListener('click', () => measure('origin'));
validateButton.addEventListener('click', () => measure('validate'));
resetButton.addEventListener('click', () => {
  trial = crypto.randomUUID();
  modified = null;
  updateButtons();
  instructions.textContent = isEdge
    ? 'Novo endereço de teste. Clique em “Baixar via CDN” para preencher o cache novamente.'
    : directHint;
});

exportButton.addEventListener('click', () => {
  const lines = ['Horário;Cenário;Status HTTP;Tempo (ms);Rede (bytes)'];
  for (const row of records) {
    lines.push([row.time, row.scenario, row.status, row.elapsed.toFixed(2).replace('.', ','), row.networkBytes ?? ''].join(';'));
  }
  const url = URL.createObjectURL(new Blob(['\uFEFF', lines.join('\r\n')], {type: 'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'redelab-medicoes.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

const connection = byId('connection');
connection.dataset.tone = isEdge ? 'good' : 'warn';
connection.lastChild.nodeValue = isEdge ? ' Borda HTTPS' : isHttp ? ' Origem HTTP' : ' Modo offline';
instructions.textContent = isEdge ? initialHint : isHttp ? directHint : offlineHint;
updateButtons();
