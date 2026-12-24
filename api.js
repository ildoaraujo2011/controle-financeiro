/**
 * Camada de comunicação com Google Apps Script Web App.
 * Não armazena credenciais ou tokens sensíveis no front-end.
 * Se API_URL estiver vazio, opera em Modo Demonstração usando localStorage com dados baseados no Budget_v2.
 */
const API_URL = 'https://script.google.com/macros/s/AKfycbxCIbnvARYpnVfyml6s4pz8zXp2SweqbcLymGV2KFx9fePNqJdGQkZIIGF5ZSAhq-nMjQ/exec'; // Cole aqui a URL do seu Web App do Google Apps Script

const DEMO_STORAGE_KEY = 'budget_v2_demo_data';

const DEFAULT_DEMO_DATA = {
  config: {
    categorias: ['Savings', 'Aluguel', 'Internet', 'Energia', 'Transporte', 'Mercado', 'FIES', 'Celular', 'Aline', 'Ildo', 'Financiamento', 'Água'],
    responsaveis: ['Ildo', 'Aline'],
    formasPagamento: ['Crédito', 'Débito'],
    alertaPercentual: 85
  },
  planejamento: [
    { categoria: 'Renda', meses: {1:8900,2:8900,3:8900,4:8900,5:8900,6:8900,7:8900,8:8900,9:8900,10:8900,11:8900,12:9253} },
    { categoria: 'Savings', meses: {1:1150,2:1150,3:1150,4:1150,5:1150,6:1150,7:1150,8:1150,9:1150,10:1150,11:1150,12:1150} },
    { categoria: 'Aluguel', meses: {1:2400,2:2400,3:2400,4:2400,5:2400,6:2400,7:2400,8:2400,9:2400,10:2400,11:2400,12:2400} },
    { categoria: 'Internet', meses: {1:120,2:120,3:120,4:120,5:120,6:120,7:120,8:120,9:120,10:120,11:120,12:120} },
    { categoria: 'Energia', meses: {1:190,2:190,3:190,4:190,5:190,6:190,7:190,8:190,9:190,10:190,11:190,12:190} },
    { categoria: 'Transporte', meses: {1:600,2:600,3:600,4:600,5:600,6:600,7:600,8:600,9:600,10:600,11:600,12:600} },
    { categoria: 'Mercado', meses: {1:1000,2:1000,3:1000,4:1000,5:1000,6:1000,7:1000,8:1000,9:1000,10:1000,11:1000,12:1000} },
    { categoria: 'FIES', meses: {1:450,2:450,3:450,4:450,5:450,6:450,7:450,8:450,9:450,10:450,11:450,12:450} },
    { categoria: 'Celular', meses: {1:90,2:90,3:90,4:90,5:90,6:90,7:90,8:90,9:90,10:90,11:90,12:90} },
    { categoria: 'Aline', meses: {1:1200,2:1200,3:1200,4:1200,5:1200,6:1200,7:1200,8:1200,9:1200,10:1200,11:1200,12:1200} },
    { categoria: 'Ildo', meses: {1:1700,2:1700,3:1700,4:1700,5:1700,6:1700,7:1700,8:1700,9:1700,10:1700,11:2266,12:2055} }
  ],
  gastos: [
    { id: 'demo-1', data: '2026-12-03', responsavel: 'Ildo', categoria: 'Mercado', valor: 510, descricao: 'Compras do mês Sonda', formaPagamento: 'Crédito' },
    { id: 'demo-2', data: '2026-12-05', responsavel: 'Ildo', categoria: 'Transporte', valor: 400, descricao: 'Combustível', formaPagamento: 'Crédito' },
    { id: 'demo-3', data: '2026-12-10', responsavel: 'Ildo', categoria: 'Ildo', valor: 2150, descricao: 'Despesas pessoais e lazer', formaPagamento: 'Crédito' },
    { id: 'demo-4', data: '2026-12-12', responsavel: 'Aline', categoria: 'Aline', valor: 1080, descricao: 'Compras pessoais e jantar', formaPagamento: 'Crédito' },
    { id: 'demo-5', data: '2026-12-15', responsavel: 'Ildo', categoria: 'Aluguel', valor: 2400, descricao: 'Aluguel mensal', formaPagamento: 'Débito' },
    { id: 'demo-6', data: '2026-12-16', responsavel: 'Aline', categoria: 'Internet', valor: 120, descricao: 'Internet fibra', formaPagamento: 'Débito' }
  ]
};

const ApiService = {
  isDemo() {
    return !API_URL || API_URL.trim() === '';
  },

  async fetchAll() {
    if (this.isDemo()) {
      const saved = localStorage.getItem(DEMO_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(DEFAULT_DEMO_DATA));
      return structuredClone(DEFAULT_DEMO_DATA);
    }

    const res = await fetch(`${API_URL}?action=getAll`);
    if (!res.ok) throw new Error('Falha ao conectar com o Google Sheets.');
    const json = await res.json();
    if (json.status !== 'ok') throw new Error(json.message || 'Erro ao carregar dados.');
    return json;
  },

  async sendPost(payload) {
    if (this.isDemo()) {
      const db = await this.fetchAll();
      if (payload.action === 'create') {
        const exists = db.gastos.some(g => g.id === payload.data.id);
        if (!exists) db.gastos.push(payload.data);
      } else if (payload.action === 'update') {
        const idx = db.gastos.findIndex(g => g.id === payload.data.id);
        if (idx >= 0) db.gastos[idx] = payload.data;
      } else if (payload.action === 'delete') {
        db.gastos = db.gastos.filter(g => g.id !== payload.id);
      }
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(db));
      return { status: 'ok' };
    }

    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // Evita preflight CORS no Apps Script
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('Erro de comunicação ao salvar dados.');
    const json = await res.json();
    if (json.status !== 'ok') throw new Error(json.message || 'Erro ao processar operação.');
    return json;
  }
};
