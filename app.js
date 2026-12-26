const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const state = {
  data: null,
  isSaving: false,
  charts: { comparativo: null, distribuicao: null, evolucao: null, resumoDonut: null }
};

const fmtBRL = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v) || 0);
const parseBRLInput = (str) => Number(String(str).replace(/\D/g, '')) / 100 || 0;

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3000);
}

function initTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });
}

function initFilterPopover() {
  const btn = document.getElementById('btnToggleFilters');
  const popover = document.getElementById('filtersPopover');
  if (!btn || !popover) return;

  const close = () => {
    popover.classList.add('hidden');
    btn.setAttribute('aria-expanded', 'false');
  };

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = popover.classList.toggle('hidden');
    btn.setAttribute('aria-expanded', String(!isHidden));
  });

  document.addEventListener('click', (e) => {
    if (!popover.contains(e.target) && e.target !== btn) close();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
}

function initFilters() {
  const now = new Date();
  const selMes = document.getElementById('filterMes');
  const selAno = document.getElementById('filterAno');
  selMes.innerHTML = MONTHS.map((m, i) => `<option value="${i + 1}" ${i === now.getMonth() ? 'selected' : ''}>${m}</option>`).join('');
  selAno.innerHTML = [2025, 2026, 2027].map(y => `<option value="${y}" ${y === now.getFullYear() ? 'selected' : ''}>${y}</option>`).join('');

  ['filterMes', 'filterAno', 'filterResponsavel', 'filterPagamento'].forEach(id => {
    document.getElementById(id).addEventListener('change', renderDashboard);
  });
  
  const hMes = document.getElementById('historyFilterMes');
  const hAno = document.getElementById('historyFilterAno');
  
  if (hMes && hAno) {
    hMes.innerHTML = '<option value="Todos">Todos os meses</option>' +
      MONTHS.map((m, i) => `<option value="${i + 1}" ${i === now.getMonth() ? 'selected' : ''}>${m}</option>`).join('');
  
    hAno.innerHTML = '<option value="Todos">Todos os anos</option>' +
      [2025, 2026, 2027].map(y => `<option value="${y}" ${y === now.getFullYear() ? 'selected' : ''}>${y}</option>`).join('');
  
    hMes.addEventListener('change', renderHistory);
    hAno.addEventListener('change', renderHistory);
  }
  
  document.getElementById('btnRefresh').addEventListener('click', loadData);
}

function populateDynamicSelects() {
  const { categorias, responsaveis, formasPagamento } = state.data.config;
  const fResp = document.getElementById('filterResponsavel');
  const currentResp = fResp.value || 'Todos';
  fResp.innerHTML = '<option value="Todos">Todos</option>' + responsaveis.map(r => `<option value="${r}">${r}</option>`).join('');
  fResp.value = currentResp;

  const fPag = document.getElementById('filterPagamento');
  const currentPag = fPag.value || 'Todos';
  fPag.innerHTML = '<option value="Todos">Todos</option>' + formasPagamento.map(p => `<option value="${p}">${p}</option>`).join('');
  fPag.value = currentPag;

  document.getElementById('inputResponsavel').innerHTML = responsaveis.map(r => `<option value="${r}">${r}</option>`).join('');
  document.getElementById('inputCategoria').innerHTML = categorias.map(c => `<option value="${c}">${c}</option>`).join('');
  document.getElementById('inputPagamento').innerHTML = formasPagamento.map(p => `<option value="${p}">${p}</option>`).join('');
}

async function loadData() {
  try {
    const banner = document.getElementById('statusBanner');
    if (ApiService.isDemo()) {
      banner.textContent = 'Modo demonstração ativo (dados salvos localmente). Configure API_URL em api.js para conectar ao Google Sheets.';
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
    state.data = await ApiService.fetchAll();
    populateDynamicSelects();
    renderDashboard();
    renderHistory();
  } catch (err) {
    showToast(`Erro: ${err.message}`);
  }
}

function renderDashboard() {
  if (!state.data) return;
  const mes = Number(document.getElementById('filterMes').value);
  const ano = Number(document.getElementById('filterAno').value);
  const resp = document.getElementById('filterResponsavel').value;
  const alerta = state.data.config.alertaPercentual || 85;
  const pag = document.getElementById('filterPagamento').value;
  
  const gastosFiltrados = state.data.gastos.filter(g => {
    const [y, m] = g.data.split('-').map(Number);
    const matchPeriodo = y === ano && m === mes;
    const matchResp = resp === 'Todos' || g.responsavel === resp;
    const matchPag = pag === 'Todos' || g.formaPagamento === pag;
    return matchPeriodo && matchResp && matchPag;
  });

  const planRenda = state.data.planejamento.find(p => p.categoria === 'Renda');
  const receita = planRenda ? (planRenda.meses[mes] || 0) : 0;

  const categoriasDespesa = state.data.planejamento.filter(p => p.categoria !== 'Renda');
  const despPlanejada = categoriasDespesa.reduce((acc, p) => acc + (p.meses[mes] || 0), 0);
  const totalRealizado = gastosFiltrados.reduce((acc, g) => acc + Number(g.valor), 0);
  const saldo = receita - totalRealizado;
  const execucao = despPlanejada > 0 ? (totalRealizado / despPlanejada) * 100 : 0;

  document.getElementById('kpiReceita').textContent = fmtBRL(receita);
  document.getElementById('kpiDespPlan').textContent = fmtBRL(despPlanejada);
  document.getElementById('kpiRealizado').textContent = fmtBRL(totalRealizado);

  const elSaldo = document.getElementById('kpiSaldo');
  elSaldo.textContent = fmtBRL(saldo);
  elSaldo.className = `kpi-value ${saldo >= 0 ? 'positive' : 'negative'}`;

  document.getElementById('kpiExecucao').textContent = `${execucao.toFixed(1)}%`;
  const bar = document.getElementById('kpiProgressBar');
  bar.style.width = `${Math.min(execucao, 100)}%`;
  bar.style.background = execucao > 100 ? '#dc2626' : execucao >= alerta ? '#d97706' : '#16a34a';

  // Tabela orçamentária
  const rows = categoriasDespesa.map(p => {
    const plan = p.meses[mes] || 0;
    const real = gastosFiltrados.filter(g => g.categoria === p.categoria).reduce((s, g) => s + Number(g.valor), 0);
    const diff = plan - real;
    const pct = plan > 0 ? (real / plan) * 100 : (real > 0 ? 101 : 0);
    const status = pct > 100 ? { cls: 'badge-over', txt: 'Ultrapassado' }
      : pct >= alerta ? { cls: 'badge-warn', txt: 'Próximo' }
      : { cls: 'badge-ok', txt: 'Dentro' };
    return { categoria: p.categoria, plan, real, diff, status };
  });

  document.getElementById('budgetTableBody').innerHTML = rows.map(r => `
    <tr>
      <td><strong>${r.categoria}</strong></td>
      <td class="num">${fmtBRL(r.plan)}</td>
      <td class="num">${fmtBRL(r.real)}</td>
      <td class="num" style="color:${r.diff < 0 ? '#dc2626' : '#16a34a'}">${fmtBRL(r.diff)}</td>
      <td class="center"><span class="badge ${r.status.cls}">${r.status.txt}</span></td>
    </tr>
  `).join('');

  const mesLabel = MONTHS[mes - 1] || '';
  const periodText = `${mesLabel}/${ano}`;
  const pill = document.getElementById('summaryPeriodPill');
  const badge = document.getElementById('filterBadge');
  if (pill) pill.textContent = periodText;
  if (badge) {
    const extra = [
      resp !== 'Todos' ? resp : null,
      pag !== 'Todos' ? pag : null
    ].filter(Boolean);
    badge.textContent = extra.length ? `${periodText} · ${extra.join(', ')}` : periodText;
  }
  
  const donutCanvas = document.getElementById('chartResumoDonut');
  if (donutCanvas) {
    if (state.charts.resumoDonut) state.charts.resumoDonut.destroy();
  
    const gastoNoOrcamento = Math.min(totalRealizado, despPlanejada || totalRealizado);
    const restanteNoOrcamento = Math.max((despPlanejada || 0) - totalRealizado, 0);
    const corExecucao = execucao > 100 ? '#dc2626' : execucao >= alerta ? '#d97706' : '#16a34a';
  
    state.charts.resumoDonut = new Chart(donutCanvas, {
      type: 'doughnut',
      data: {
        labels: ['Despesas', 'Disponível'],
        datasets: [{
          data: despPlanejada > 0 ? [gastoNoOrcamento, restanteNoOrcamento] : [totalRealizado, 0],
          backgroundColor: [corExecucao, '#e2e8f0'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        rotation: -90,
        circumference: 180,
        cutout: '76%',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.label}: ${fmtBRL(ctx.raw)}`
            }
          }
        }
      }
    });
  }

renderCharts(rows, ano, resp, pag);
}

function renderCharts(rows, ano, resp, pag) {
  ['comparativo', 'distribuicao', 'evolucao'].forEach(k => {
    if (state.charts[k]) {
      state.charts[k].destroy();
      state.charts[k] = null;
    }
  });

  state.charts.comparativo = new Chart(document.getElementById('chartComparativo'), {
    type: 'bar',
    data: {
      labels: rows.map(r => r.categoria),
      datasets: [
        { label: 'Planejado', data: rows.map(r => r.plan), backgroundColor: '#cbd5e1' },
        { label: 'Realizado', data: rows.map(r => r.real), backgroundColor: '#0f766e' }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false }
  });

  const nonZero = rows.filter(r => r.real > 0);
    state.charts.distribuicao = new Chart(document.getElementById('chartDistribuicao'), {
      type: 'doughnut',
      data: {
        labels: nonZero.map(r => r.categoria),
        datasets: [{
          data: nonZero.map(r => r.real),
          backgroundColor: [
            '#0f766e', '#16a34a', '#2563eb', '#d97706', '#dc2626',
            '#7c3aed', '#64748b', '#0891b2', '#db2777', '#ca8a04'
          ]
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right', // Move a legenda para a lateral direita
            align: 'center',
            labels: {
              boxWidth: 14,
              padding: 12,
              usePointStyle: true // Deixa o ícone da legenda circular (opcional)
            }
          }
        }
      }
    });

  const planRenda = state.data.planejamento.find(p => p.categoria === 'Renda');
  const receitas = MONTHS.map((_, i) => planRenda ? (planRenda.meses[i + 1] || 0) : 0);
  const despesas = MONTHS.map((_, i) =>
      state.data.gastos
        .filter(g => {
          const [y, m] = g.data.split('-').map(Number);
          return y === ano && m === (i + 1)
            && (resp === 'Todos' || g.responsavel === resp)
            && (pag === 'Todos' || g.formaPagamento === pag);
        })
        .reduce((s, g) => s + Number(g.valor), 0)
    );
  const saldos = receitas.map((r, i) => r - despesas[i]);

  state.charts.evolucao = new Chart(document.getElementById('chartEvolucao'), {
    type: 'line',
    data: {
      labels: MONTHS,
      datasets: [
        { label: 'Receitas', data: receitas, borderColor: '#16a34a', tension: 0.3 },
        { label: 'Despesas', data: despesas, borderColor: '#dc2626', tension: 0.3 },
        { label: 'Saldo', data: saldos, borderColor: '#0f766e', tension: 0.3 }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false }
  });
}

function renderHistory() {
  const mesSel = document.getElementById('historyFilterMes')?.value || 'Todos';
  const anoSel = document.getElementById('historyFilterAno')?.value || 'Todos';

  const list = [...state.data.gastos]
    .filter(g => {
      if (!g.data) return false;
      const [y, m] = g.data.split('-').map(Number);
      const matchMes = mesSel === 'Todos' || m === Number(mesSel);
      const matchAno = anoSel === 'Todos' || y === Number(anoSel);
      return matchMes && matchAno;
    })
    .sort((a, b) => {
      const timeA = new Date(`${a.data}T00:00:00`).getTime() || 0;
      const timeB = new Date(`${b.data}T00:00:00`).getTime() || 0;
      if (timeB !== timeA) return timeB - timeA;

      const regA = a.dataRegistro ? new Date(a.dataRegistro).getTime() : 0;
      const regB = b.dataRegistro ? new Date(b.dataRegistro).getTime() : 0;
      return regB - regA;
    });

  document.getElementById('historyCount').textContent = `${list.length} registros`;
  document.getElementById('historyTableBody').innerHTML = list.map(g => `
    <tr>
      <td>${g.data ? g.data.split('-').reverse().join('/') : ''}</td>
      <td>${g.responsavel}</td>
      <td>${g.categoria}</td>
      <td>${g.descricao}</td>
      <td>${g.formaPagamento}</td>
      <td class="num"><strong>${fmtBRL(g.valor)}</strong></td>
      <td class="center">
        <button class="btn btn-outline btn-sm" onclick="editExpense('${g.id}')">Editar</button>
        <button class="btn btn-danger btn-sm" onclick="deleteExpense('${g.id}')">Excluir</button>
      </td>
    </tr>
  `).join('');
}

window.editExpense = function (id) {
  const g = state.data.gastos.find(x => x.id === id);
  if (!g) return;
  document.getElementById('expenseId').value = g.id;
  document.getElementById('inputData').value = g.data;
  document.getElementById('inputResponsavel').value = g.responsavel;
  document.getElementById('inputCategoria').value = g.categoria;
  document.getElementById('inputValor').value = fmtBRL(g.valor);
  document.getElementById('inputPagamento').value = g.formaPagamento;
  document.getElementById('inputDescricao').value = g.descricao;
  document.getElementById('formTitle').textContent = 'Editar Despesa';
  document.getElementById('btnSalvar').textContent = 'Atualizar Lançamento';
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteExpense = async function (id) {
  if (!confirm('Deseja realmente excluir este lançamento?')) return;
  try {
    await ApiService.sendPost({ action: 'delete', id });
    showToast('Lançamento excluído!');
    await loadData();
  } catch (err) {
    showToast(`Erro ao excluir: ${err.message}`);
  }
};

function clearForm() {
  document.getElementById('expenseForm').reset();
  document.getElementById('expenseId').value = '';
  document.getElementById('inputData').value = new Date().toISOString().split('T')[0];
  document.getElementById('formTitle').textContent = 'Registrar Despesa';
  document.getElementById('btnSalvar').textContent = 'Salvar Lançamento';
}

function initForm() {
  document.getElementById('inputData').value = new Date().toISOString().split('T')[0];
  document.getElementById('inputValor').addEventListener('input', (e) => {
    const val = parseBRLInput(e.target.value);
    e.target.value = val ? fmtBRL(val) : '';
  });
  document.getElementById('btnLimpar').addEventListener('click', clearForm);

  document.getElementById('expenseForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.isSaving) return;

    const idField = document.getElementById('expenseId').value;
    const valor = parseBRLInput(document.getElementById('inputValor').value);
    const data = {
      id: idField || (crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}`),
      data: document.getElementById('inputData').value,
      responsavel: document.getElementById('inputResponsavel').value,
      categoria: document.getElementById('inputCategoria').value,
      valor,
      formaPagamento: document.getElementById('inputPagamento').value,
      descricao: document.getElementById('inputDescricao').value.trim()
    };

    if (!data.data || !data.descricao || valor <= 0) {
      showToast('Preencha todos os campos obrigatórios com um valor válido.');
      return;
    }

    try {
      state.isSaving = true;
      document.getElementById('btnSalvar').disabled = true;
      await ApiService.sendPost({ action: idField ? 'update' : 'create', data });
      showToast(idField ? 'Lançamento atualizado!' : 'Despesa salva com sucesso!');
      clearForm();
      await loadData();
    } catch (err) {
      showToast(`Erro ao salvar: ${err.message}`);
    } finally {
      state.isSaving = false;
      document.getElementById('btnSalvar').disabled = false;
    }
  });
}

initTabs();
initFilterPopover();
initFilters();
initForm();
loadData();
