
/* Toast (sucesso/info, some sozinho) e Snackbar (erro com acao) */
let toastTimer = null;
window.showToastPadrao = function(message, type = 'success') {
  let el = document.getElementById('appToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'appToast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  clearTimeout(toastTimer);
  el.className = 'app-toast show';
  el.dataset.type = type;
  el.innerHTML = '';
  const span = document.createElement('span');
  span.textContent = message;
  el.appendChild(span);
  el.onclick = () => el.classList.remove('show');
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}
function showSnackbar(message, actionLabel, onAction) {
  let el = document.getElementById('appToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'appToast';
    el.setAttribute('role', 'alert');
    document.body.appendChild(el);
  }
  clearTimeout(toastTimer);
  el.className = 'app-toast show';
  el.dataset.type = 'error';
  el.innerHTML = '';
  const span = document.createElement('span');
  span.textContent = message;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'app-toast-action';
  btn.textContent = actionLabel;
  btn.onclick = () => { el.classList.remove('show'); if (onAction) onAction(); };
  el.append(span, btn);
  el.onclick = null;
  toastTimer = setTimeout(() => el.classList.remove('show'), 8000);
}

/* ===== Loading em botoes + modal de avisos (padrao visual do sistema) ===== */
function setBtnLoading(btn, label, iconOnly) {
  if (!btn) return () => {};
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.classList.add('btn-loading');
  if (iconOnly) btn.classList.add('btn-loading-icon');
  if (label) btn.textContent = label;
  return () => {
    btn.disabled = false;
    btn.classList.remove('btn-loading', 'btn-loading-icon');
    btn.innerHTML = original;
  };
}
async function withBtnLoading(btn, label, fn, iconOnly) {
  if (btn && btn.disabled) return;
  const done = setBtnLoading(btn, label, iconOnly);
  try { return await fn(); } finally { done(); }
}
function showAlertModal(message, title = 'Aviso', type = 'info') {
  return new Promise(resolve => {
    let overlay = document.getElementById('appAlertModal');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'appAlertModal';
      overlay.className = 'app-alert-overlay';
      overlay.innerHTML = `<div class="app-alert-card" role="alertdialog" aria-modal="true">
        <h3 class="app-alert-title"></h3>
        <p class="app-alert-message"></p>
        <div class="app-alert-actions"><button type="button" class="btn btn-primary app-alert-ok">OK</button></div>
      </div>`;
      document.body.appendChild(overlay);
    }
    overlay.querySelector('.app-alert-card').dataset.type = type;
    overlay.querySelector('.app-alert-title').textContent = title;
    overlay.querySelector('.app-alert-message').textContent = message;
    overlay.classList.add('show');
    const ok = overlay.querySelector('.app-alert-ok');
    const close = () => { overlay.classList.remove('show'); resolve(true); };
    ok.onclick = close;
    overlay.onclick = e => { if (e.target === overlay) close(); };
    ok.focus();
  });
}

// Estado da aplicação
let currentUser = null;
let isAdmin = false;
let notasFiscais = [];
let filteredNotas = []; // Notas após aplicação de filtros
let editingNFId = null;
let deleteNFId = null;
let currentView = 'fornecedores'; // 'fornecedores' | 'cd'
let editingCDId = null;
let deleteView = 'fornecedores';

// Controle de paginação
let currentPage = 1;
const recordsPerPage = 25;

// Controle de ordenação
let currentSortColumn = 'data';
let currentSortDirection = 'desc';
let sortHistory = [];

// Variável para o cliente Supabase
let supabaseClient = null;

// Elementos do DOM
const loginScreen = document.getElementById('loginScreen');
const mainScreen = document.getElementById('mainScreen');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');
const currentUserName = document.getElementById('currentUserName');
const currentUserRole = document.getElementById('currentUserRole');
const newNFBtn = document.getElementById('newNFBtn');
const toggleFiltersBtn = document.getElementById('toggleFiltersBtn');
const exportReportBtn = document.getElementById('exportReportBtn');
const filtersWrapper = document.getElementById('filtersWrapper');
const nfModal = document.getElementById('nfModal');
const confirmModal = document.getElementById('confirmModal');
const nfForm = document.getElementById('nfForm');
const notasTableBody = document.getElementById('notasTableBody');
const emptyState = document.getElementById('emptyState');
const totalNotas = document.getElementById('totalNotas');

// Inicialização (scripts com defer: DOM já pronto, sem espera artificial)
supabaseClient = window.supabaseClient;
if (!supabaseClient) {
    showConfigError();
} else {
    setupEventListeners();
    setupSortListeners();
    checkAuth();
}

// Mostrar erro de configuração
function showConfigError() {
    if (loginError) {
        loginError.innerHTML = `
            <strong>⚠️ Erro ao Conectar com Supabase</strong><br>
            Verifique se as credenciais estão corretas no arquivo <code>config.js</code><br>
            <small>Abra o Console (F12) para mais detalhes do erro.</small>
        `;
        loginError.classList.add('active');
    }
    showAlertModal('Erro ao conectar com o banco de dados. Verifique o console (F12).', 'Erro', 'error');
}

// Verificar autenticação
async function checkAuth() {
    const { data: { session } } = await supabaseClient.auth.getSession();

    if (session) {
        await loadUserData(session.user);
        showMainScreen();
    } else {
        showLoginScreen();
    }
}

// Carregar dados do usuário
async function loadUserData(user) {
    const { data, error } = await supabaseClient
        .from('usuarios')
        .select('*')
        .eq('email', user.email)
        .single();

    if (data) {
        currentUser = data;
        isAdmin = data.role === 'admin';
        updateUserDisplay();
    }
}

// Atualizar exibição do usuário
function updateUserDisplay() {
    const userNameElements = document.querySelectorAll('#currentUserName');
    const userRoleElements = document.querySelectorAll('#currentUserRole');

    userNameElements.forEach(el => {
        el.textContent = currentUser.nome;
    });

    userRoleElements.forEach(el => {
        el.textContent = isAdmin ? 'Administrador' : 'Fiscal';
    });

    // Conferência de acatamento: só o administrador marca notas em lote
    const acatamentoBtn = document.getElementById('acatamentoBtn');
    if (acatamentoBtn) acatamentoBtn.style.display = isAdmin ? '' : 'none';
}

// Event Listeners
function setupEventListeners() {
    // Login
    loginForm.addEventListener('submit', handleLogin);

    // Logout
    logoutBtn.addEventListener('click', handleLogout);

    // Nova nota/entrega (desktop): abre o formulário da visão atual
    newNFBtn.addEventListener('click', () => currentView === 'cd' ? openNewCDModal() : openNewNFModal());

    // Seletor em pílula Fornecedores / CD (desktop e mobile)
    document.querySelectorAll('.view-switch-btn').forEach(btn => {
        btn.addEventListener('click', () => setView(btn.dataset.view));
    });

    // FAB (mobile): abre as opções Fornecedor / CD com fundo desfocado
    const fabMobile = document.getElementById('fabMobile');
    if (fabMobile) {
        fabMobile.addEventListener('click', toggleFabOptions);
    }
    document.getElementById('fabBackdrop').addEventListener('click', closeFabOptions);
    document.getElementById('fabOptionFornecedor').addEventListener('click', () => { closeFabOptions(); if (currentView !== 'fornecedores') setView('fornecedores', false); openNewNFModal(); });
    document.getElementById('fabOptionCD').addEventListener('click', () => { closeFabOptions(); if (currentView !== 'cd') setView('cd', false); openNewCDModal(); });

    // Modal CD
    document.getElementById('closeCDModal').addEventListener('click', closeCDModal);
    document.getElementById('cancelCDBtn').addEventListener('click', closeCDModal);
    document.getElementById('cdForm').addEventListener('submit', handleCDSubmit);
    document.getElementById('cdValor').addEventListener('input', formatCurrency);
    const cdModalEl = document.getElementById('cdModal');
    cdModalEl.addEventListener('click', (e) => { if (e.target === cdModalEl) closeCDModal(); });

    // Toggle Filtros
    toggleFiltersBtn.addEventListener('click', toggleFilters);

    // Exportar Relatório — único listener
    exportReportBtn.addEventListener('click', exportReport);

    // Conferência de acatamento por planilha
    const acatamentoBtn = document.getElementById('acatamentoBtn');
    if (acatamentoBtn) acatamentoBtn.addEventListener('click', () => {
        if (!isAdmin) { showAlertModal('Somente o administrador pode conferir o acatamento.', 'Aviso', 'error'); return; }
        document.getElementById('acatamentoFile').click();
    });
    const acatamentoFile = document.getElementById('acatamentoFile');
    if (acatamentoFile) acatamentoFile.addEventListener('change', handleAcatamentoFile);
    document.getElementById('closeAcatamentoModal').addEventListener('click', closeAcatamentoModal);
    document.getElementById('acatamentoCancelBtn').addEventListener('click', closeAcatamentoModal);
    document.getElementById('acatamentoOkBtn').addEventListener('click', closeAcatamentoModal);
    document.getElementById('acatamentoConfirmBtn').addEventListener('click', e => confirmAcatamento(e.currentTarget));
    document.getElementById('acatamentoCopyBtn').addEventListener('click', e => copyAcatamentoResumo(e.currentTarget));

    // Sidebar Toggle (mobile)
    const sidebarToggle = document.getElementById('sidebarToggle');
    if (sidebarToggle) {
        sidebarToggle.addEventListener('click', toggleSidebar);
    }

    // Fechar sidebar ao clicar fora (mobile)
    const sidebar = document.getElementById('sidebar');
    const mainContent = document.querySelector('.main-content');
    if (sidebar && mainContent) {
        mainContent.addEventListener('click', () => {
            if (window.innerWidth <= 768 && sidebar.classList.contains('active')) {
                sidebar.classList.remove('active');
            }
        });
    }

    // Fechar modals
    document.getElementById('closeModal').addEventListener('click', closeNFModal);
    document.getElementById('cancelBtn').addEventListener('click', closeNFModal);
    document.getElementById('closeConfirmModal').addEventListener('click', closeConfirmModal);
    document.getElementById('cancelDeleteBtn').addEventListener('click', closeConfirmModal);

    // Confirmar delete
    document.getElementById('confirmDeleteBtn').addEventListener('click', deleteNotaFiscal);

    // Submit form NF
    nfForm.addEventListener('submit', handleNFSubmit);

    // Filtros
    document.getElementById('filterFornecedor').addEventListener('input', debounce(applyFilters));
    document.getElementById('filterNF').addEventListener('input', debounce(applyFilters));
    document.getElementById('openDatePicker').addEventListener('click', toggleRangeCal);
    document.getElementById('filterData').addEventListener('click', toggleRangeCal);
    document.getElementById('filterStatus').addEventListener('change', applyFilters);
    document.getElementById('clearFiltersBtn').addEventListener('click', e => clearFilters(e.currentTarget));

    // Paginação
    document.getElementById('prevPage').addEventListener('click', e => changePage(currentPage - 1, e.currentTarget));
    document.getElementById('nextPage').addEventListener('click', e => changePage(currentPage + 1, e.currentTarget));

    
// Formatação de valores
    document.getElementById('nfValor').addEventListener('input', formatCurrency);
    document.getElementById('nfNumero').addEventListener('input', formatNF);

    // Fechar modal clicando fora
    nfModal.addEventListener('click', (e) => {
        if (e.target === nfModal) closeNFModal();
    });
    confirmModal.addEventListener('click', (e) => {
        if (e.target === confirmModal) closeConfirmModal();
    });
    const acatamentoModal = document.getElementById('acatamentoModal');
    if (acatamentoModal) acatamentoModal.addEventListener('click', (e) => {
        if (e.target === acatamentoModal) closeAcatamentoModal();
    });

    // ESC fecha qualquer modal aberto (e o calendário de período)
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const acatamentoModal = document.getElementById('acatamentoModal');
        if (acatamentoModal && acatamentoModal.classList.contains('active')) {
            closeAcatamentoModal();
            return;
        }
        const cdModalEsc = document.getElementById('cdModal');
        if (cdModalEsc && cdModalEsc.classList.contains('active')) {
            closeCDModal();
            return;
        }
        if (document.getElementById('fabOptions').classList.contains('show')) {
            closeFabOptions();
            return;
        }
        if (confirmModal.classList.contains('active')) {
            closeConfirmModal();
            return;
        }
        if (nfModal.classList.contains('active')) {
            closeNFModal();
            return;
        }
        if (typeof closeRangeCal === 'function') closeRangeCal();
    });
}

// Toggle Sidebar (mobile)
function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    sidebar.classList.toggle('active');
}

// Toggle Filtros
function toggleFilters() {
    const filtersContent = document.getElementById('filtersContent');
    const toggleBtn = document.getElementById('toggleFiltersBtn');
    const filtersHeader = document.querySelector('.filters-header');

    filtersContent.classList.toggle('active');
    toggleBtn.classList.toggle('active');
    if (filtersHeader) filtersHeader.classList.toggle('active');
}

// Setup listeners de ordenação
function setupSortListeners() {
    document.getElementById('notasTableHead').addEventListener('click', (e) => {
        const header = e.target.closest('.sortable');
        if (header) handleSort(header.dataset.column);
    });
}

// Login
async function handleLogin(e) {
    e.preventDefault();
    const loginBtn = e.target.querySelector('button[type="submit"]');
    if (loginBtn.disabled) return;
    const doneLogin = setBtnLoading(loginBtn, 'Entrando...');

    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;

    loginError.textContent = '';
    loginError.classList.remove('active');

    try {
        const { data: usuarios, error: searchError } = await supabaseClient
            .from('usuarios')
            .select('email')
            .eq('username', username);

        if (searchError) {
            console.error('Erro ao buscar usuário:', searchError);
            throw new Error('Erro ao conectar com o banco de dados');
        }

        if (!usuarios || usuarios.length === 0) {
            throw new Error('Usuário não encontrado');
        }

        const userEmail = usuarios[0].email;

        const { data: authData, error: authError } = await supabaseClient.auth.signInWithPassword({
            email: userEmail,
            password: password
        });

        if (authError) {
            console.error('Erro de autenticação:', authError);
            throw new Error('Senha incorreta');
        }

        const { data: userData, error: userError } = await supabaseClient
            .from('usuarios')
            .select('*')
            .eq('email', userEmail)
            .single();

        if (userError || !userData) {
            throw new Error('Erro ao carregar dados do usuário');
        }

        currentUser = userData;
        isAdmin = userData.role === 'admin';

        console.log('✅ Login realizado com sucesso!');
        console.log('Usuário:', currentUser.nome);
        console.log('Role:', currentUser.role);

        showMainScreen();

    } catch (error) {
        doneLogin();
        console.error('Erro no login:', error);
        loginError.textContent = error.message || 'Erro ao fazer login';
        loginError.classList.add('active');
    }
}

// Logout
async function handleLogout() {
    if (logoutBtn.disabled) return;
    const doneLogout = setBtnLoading(logoutBtn, null, true);
    await supabaseClient.auth.signOut();
    doneLogout();
    currentUser = null;
    isAdmin = false;
    showLoginScreen();
    loginForm.reset();
}

// Mostrar telas
function showLoginScreen() {
    loginScreen.classList.add('active');
    mainScreen.classList.remove('active');
}

function showMainScreen() {
    loginScreen.classList.remove('active');
    mainScreen.classList.add('active');
    updateUserDisplay();
    loadNotasFiscais();
}

// ========================================
// VISÕES: FORNECEDORES / CD
// ========================================
const VIEW_COLUMNS = {
    fornecedores: [
        { col: 'data', label: 'Data' }, { col: 'fornecedor', label: 'Fornecedor' },
        { col: 'numero_nf', label: 'NF' }, { col: 'valor', label: 'Valor' },
        { col: 'hora_chegada', label: 'Chegada' }, { col: null, label: 'Temp.' },
        { col: 'hora_saida', label: 'Saída' }, { col: 'observacao', label: 'Observação' },
        { col: 'status', label: 'Status' }, { col: null, label: 'Ações', cls: 'actions-column' }
    ],
    cd: [
        { col: 'data', label: 'Data' }, { col: 'categoria', label: 'Categoria' },
        { col: 'carregamento', label: 'Carregamento' }, { col: 'temperatura', label: 'Temp.' },
        { col: 'valor', label: 'Valor' }, { col: 'status', label: 'Status' },
        { col: null, label: 'Ações', cls: 'actions-column' }
    ]
};

function renderTableHead() {
    document.getElementById('notasTableHead').innerHTML = '<tr>' + VIEW_COLUMNS[currentView].map(c => {
        if (!c.col) return `<th class="${c.cls || ''}"><div class="th-content">${c.label}</div></th>`;
        const active = currentSortColumn === c.col;
        const icon = active ? (currentSortDirection === 'asc' ? '↑' : '↓') : '⇅';
        return `<th class="sortable${active ? ' active' : ''}" data-column="${c.col}"><div class="th-content">${c.label} <span class="sort-icon">${icon}</span></div></th>`;
    }).join('') + '</tr>';
}

function setView(view, reload = true) {
    if (view !== 'fornecedores' && view !== 'cd') return;
    currentView = view;
    const isCD = view === 'cd';
    document.querySelectorAll('.view-switch-btn').forEach(btn => {
        const active = btn.dataset.view === view;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.getElementById('pageTitle').textContent = isCD ? 'Entregas do CD' : 'Entregas de Fornecedores';
    newNFBtn.querySelector('.btn-text').textContent = isCD ? 'Nova Entrega CD' : 'Nova Nota Fiscal';
    // Conferência por planilha é só de fornecedores; CD é manual
    const acatamentoBtn = document.getElementById('acatamentoBtn');
    if (acatamentoBtn) acatamentoBtn.style.display = (!isCD && isAdmin) ? '' : 'none';
    // Filtros acompanham a visão
    document.getElementById('filterFornecedorLabel').textContent = isCD ? 'Categoria' : 'Fornecedor';
    document.getElementById('filterFornecedor').placeholder = isCD ? 'Buscar categoria...' : 'Buscar fornecedor...';
    document.getElementById('filterNFLabel').textContent = isCD ? 'Carregamento' : 'Número da NF';
    document.getElementById('filterNF').placeholder = isCD ? 'Buscar carregamento...' : 'Buscar nº...';
    const statusSel = document.getElementById('filterStatus');
    const devolvidaOpt = statusSel.querySelector('option[value="Devolvida"]');
    if (devolvidaOpt) devolvidaOpt.style.display = isCD ? 'none' : '';
    if (isCD && statusSel.value === 'Devolvida') statusSel.value = '';
    document.getElementById('emptyTitle').textContent = isCD ? 'Nenhuma entrega do CD cadastrada' : 'Nenhuma nota fiscal cadastrada';
    document.getElementById('emptyText').textContent = isCD ? 'Comece criando a primeira entrega do CD' : 'Comece criando sua primeira nota fiscal';
    document.getElementById('emptyBtnText').textContent = isCD ? 'Cadastrar primeira entrega' : 'Cadastrar primeira nota';
    document.getElementById('emptyTitleMobile').textContent = isCD ? 'Nenhuma entrega do CD' : 'Nenhuma nota fiscal';
    // Ordenação volta ao padrão se a coluna não existe nesta visão
    if (!VIEW_COLUMNS[view].some(c => c.col === currentSortColumn)) {
        currentSortColumn = 'data';
        currentSortDirection = 'desc';
    }
    renderTableHead();
    currentPage = 1;
    if (reload) loadNotasFiscais();
}

function toggleFabOptions() {
    const open = document.getElementById('fabOptions').classList.contains('show');
    if (open) closeFabOptions();
    else {
        document.getElementById('fabOptions').classList.add('show');
        document.getElementById('fabOptions').setAttribute('aria-hidden', 'false');
        document.getElementById('fabBackdrop').classList.add('show');
        const fab = document.getElementById('fabMobile');
        fab.classList.add('open');
        fab.setAttribute('aria-expanded', 'true');
    }
}
function closeFabOptions() {
    document.getElementById('fabOptions').classList.remove('show');
    document.getElementById('fabOptions').setAttribute('aria-hidden', 'true');
    document.getElementById('fabBackdrop').classList.remove('show');
    const fab = document.getElementById('fabMobile');
    fab.classList.remove('open');
    fab.setAttribute('aria-expanded', 'false');
}

// ========================================
// CARREGAMENTO PAGINADO NO SERVIDOR
// Antes: baixava TODAS as notas (select *) em lotes sequenciais de 1000 a cada abertura,
// login, salvar e excluir. Agora: só a página atual (25), com filtro e ordenação no banco.
// ========================================
const NOTA_COLUMNS = 'id,data,fornecedor,numero_nf,valor,hora_chegada,temperatura,hora_saida,observacao,status';
const CD_COLUMNS = 'id,data,categoria,carregamento,temperatura,valor,status';
let totalCount = 0;
let reqSeq = 0;
let nfExact = false; // fallback se numero_nf for numérico no banco

function buildNotasQuery() {
    const busca1 = document.getElementById('filterFornecedor').value.trim();
    const busca2Raw = document.getElementById('filterNF').value.trim();
    const status = document.getElementById('filterStatus').value;
    const like = v => `%${v.replace(/[%_\\]/g, '\\$&')}%`;

    let q;
    if (currentView === 'cd') {
        q = supabaseClient.from('entregas_cd').select(CD_COLUMNS, { count: 'exact' });
        if (busca1) q = q.ilike('categoria', like(busca1));
        if (busca2Raw) q = q.ilike('carregamento', like(busca2Raw));
    } else {
        const nf = busca2Raw.replace(/\D/g, '');
        q = supabaseClient.from('notas_fiscais').select(NOTA_COLUMNS, { count: 'exact' });
        if (busca1) q = q.ilike('fornecedor', like(busca1));
        if (nf) q = nfExact ? q.eq('numero_nf', nf) : q.ilike('numero_nf', `%${nf}%`);
    }
    if (status) q = q.eq('status', status);
    if (rangeStart && rangeEnd) q = q.gte('data', rangeStart).lte('data', rangeEnd);
    return q.order(currentSortColumn, { ascending: currentSortDirection === 'asc', nullsFirst: false }).order('id');
}

function isMissingCDTable(error) {
    return error && (error.code === '42P01' || error.code === 'PGRST205' ||
        /entregas_cd/.test(error.message || ''));
}

async function loadNotasFiscais(btn, label) {
    if (btn && btn.disabled) return;
    const done = setBtnLoading(btn, label || 'Carregando...');
    try { await loadNotasFiscaisInterno(); } finally { done(); }
}
async function loadNotasFiscaisInterno() {
    const seq = ++reqSeq; // descarta respostas antigas se o usuário digitar rápido
    document.body.classList.add('is-loading');
    try {
        const from = (currentPage - 1) * recordsPerPage;
        const { data, error, count } = await buildNotasQuery().range(from, from + recordsPerPage - 1);

        if (error && error.code === '42883' && !nfExact) { nfExact = true; return loadNotasFiscaisInterno(); }
        if (seq !== reqSeq) return;
        if (error) throw error;

        totalCount = count ?? (data || []).length;
        const lastPage = Math.max(1, Math.ceil(totalCount / recordsPerPage));
        if (!(data || []).length && currentPage > lastPage) { currentPage = lastPage; return loadNotasFiscaisInterno(); }
        notasFiscais = data || [];
        renderNotasFiscais(notasFiscais);
    } catch (error) {
        if (seq !== reqSeq) return;
        console.error('Erro ao carregar notas:', error);
        if (currentView === 'cd' && isMissingCDTable(error)) {
            notasFiscais = [];
            totalCount = 0;
            renderNotasFiscais([]);
            showAlertModal('A tabela do CD ainda não foi criada no Supabase. Rode o arquivo entregas-cd.sql no SQL Editor uma vez e recarregue a página.', 'Falta um passo', 'error');
        } else {
            showSnackbar(currentView === 'cd' ? 'Erro ao carregar entregas do CD.' : 'Erro ao carregar notas fiscais.', 'Tentar novamente', () => loadNotasFiscais());
        }
    } finally {
        if (seq === reqSeq) document.body.classList.remove('is-loading');
    }
}

function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function debounce(fn, ms = 300) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

// Checkbox de acatada: só o admin marca/desmarca, direto na lista
function acatadaCheckboxHTML(item, withLabel) {
    if (!isAdmin) return '';
    const checked = item.status === 'Acatada' ? 'checked' : '';
    const disabled = item.status === 'Devolvida' ? 'disabled title="Nota devolvida - altere pelo Editar"' : 'title="Marcar como acatada"';
    return `<label class="check-acatada"><input type="checkbox" ${checked} ${disabled} onchange="toggleAcatada('${item.id}', this)">${withLabel ? '<span>Acatada</span>' : ''}</label>`;
}

async function toggleAcatada(id, checkbox) {
    if (!isAdmin) return;
    const item = notasFiscais.find(n => n.id === id);
    if (!item) return;
    const novoStatus = checkbox.checked ? 'Acatada' : 'Não Acatada';
    const label = checkbox.closest('.check-acatada');
    checkbox.disabled = true;
    if (label) label.classList.add('is-saving');
    const tabela = currentView === 'cd' ? 'entregas_cd' : 'notas_fiscais';
    const { error } = await supabaseClient.from(tabela).update({ status: novoStatus }).eq('id', id);
    if (error) {
        console.error('Erro ao alterar status:', error);
        checkbox.checked = item.status === 'Acatada';
        checkbox.disabled = false;
        if (label) label.classList.remove('is-saving');
        showSnackbar('Erro ao alterar o status.', 'Tentar novamente', () => { checkbox.checked = novoStatus === 'Acatada'; toggleAcatada(id, checkbox); });
        return;
    }
    item.status = novoStatus;
    showToast(novoStatus === 'Acatada' ? 'Marcada como Acatada.' : 'Marcada como Não Acatada.');
    // Com filtro de status ativo, recarrega para a lista refletir; senão atualiza no lugar
    if (document.getElementById('filterStatus').value) {
        await loadNotasFiscais();
    } else {
        renderNotasFiscais(notasFiscais);
    }
}

// Renderizar notas fiscais (desktop e mobile)
function renderNotasFiscais(notas) {
    // Atualizar filteredNotas globalmente para que a paginação saiba o que exibir
    filteredNotas = notas;
    
    const total = totalCount;
    const totalFmt = total.toLocaleString('pt-BR');
    const rotuloTotal = currentView === 'cd' ? (total === 1 ? 'entrega' : 'entregas') : (total === 1 ? 'nota' : 'notas');
    totalNotas.textContent = `${totalFmt} ${rotuloTotal}`;

    const totalNotasMobile = document.getElementById('totalNotasMobile');
    if (totalNotasMobile) {
        totalNotasMobile.textContent = `${totalFmt} ${rotuloTotal}`;
    }

    // Paginação Desktop
    const totalPages = Math.ceil(total / recordsPerPage) || 1;
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;
    
    const startIndex = (currentPage - 1) * recordsPerPage;
    const endIndex = Math.min(startIndex + recordsPerPage, total);
    const paginatedNotas = notas;

    updatePaginationUI(total, totalPages);

    // Desktop: Tabela
    if (total === 0) {
        notasTableBody.innerHTML = '';
        emptyState.classList.add('active');
        document.getElementById('paginationContainer').style.display = 'none';
    } else {
        emptyState.classList.remove('active');
        document.getElementById('paginationContainer').style.display = 'flex';
        notasTableBody.innerHTML = paginatedNotas.map(nota => {
            const statusClass = nota.status.toLowerCase().replace(/\s/g, '-').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

            if (currentView === 'cd') {
                return `
                <tr data-id="${nota.id}">
                    <td>${formatDate(nota.data)}</td>
                    <td>${esc(nota.categoria)}</td>
                    <td>${esc(nota.carregamento)}</td>
                    <td>${esc(nota.temperatura) || '-'}</td>
                    <td>${formatCurrencyDisplay(nota.valor)}</td>
                    <td><div class="status-cell">${acatadaCheckboxHTML(nota, false)}<span class="status-badge ${statusClass}">${esc(nota.status)}</span></div></td>
                    <td class="actions-column">
                        <div class="action-buttons">
                            <button class="btn-action edit" onclick="editEntregaCD('${nota.id}')" title="Editar">
                                <i class="fas fa-edit"></i>
                            </button>
                            ${isAdmin ? `
                                <button class="btn-action delete" onclick="confirmDelete('${nota.id}')" title="Excluir">
                                    <i class="fas fa-trash"></i>
                                </button>
                            ` : ''}
                        </div>
                    </td>
                </tr>`;
            }

            return `
                <tr data-id="${nota.id}">
                    <td>${formatDate(nota.data)}</td>
                    <td>${esc(nota.fornecedor)}</td>
                    <td>${formatNFNumber(nota.numero_nf)}</td>
                    <td>${formatCurrencyDisplay(nota.valor)}</td>
                    <td>${esc(nota.hora_chegada)|| '-'}</td>
                    <td>${esc(nota.temperatura)|| '-'}</td>
                    <td>${esc(nota.hora_saida)|| '-'}</td>
                    <td title="${esc(nota.observacao || '')}">${esc(nota.observacao)|| '-'}</td>
                    <td><div class="status-cell">${acatadaCheckboxHTML(nota, false)}<span class="status-badge ${statusClass}">${esc(nota.status)}</span></div></td>
                    <td class="actions-column">
                        <div class="action-buttons">
                            <button class="btn-action edit" onclick="editNotaFiscal('${nota.id}')" title="Editar">
                                <i class="fas fa-edit"></i>
                            </button>
                            ${isAdmin ? `
                                <button class="btn-action delete" onclick="confirmDelete('${nota.id}')" title="Excluir">
                                    <i class="fas fa-trash"></i>
                                </button>
                            ` : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    // Mobile: Cards (exibe todos os filtrados, sem paginação conforme padrão mobile de scroll)
    const notasCards = document.getElementById('notasCards');
    const emptyStateMobile = document.getElementById('emptyStateMobile');

    if (notasCards && emptyStateMobile) {
        if (total === 0) {
            notasCards.innerHTML = '';
            emptyStateMobile.classList.add('active');
        } else {
            emptyStateMobile.classList.remove('active');
            notasCards.innerHTML = notas.map(nota => {
                const statusClass = nota.status.toLowerCase().replace(/\s/g, '-').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

                if (currentView === 'cd') {
                    return `
                    <div class="nota-card" data-id="${nota.id}">
                        <div class="nota-card-header">
                            <div class="nota-card-title">
                                <div class="nota-card-fornecedor">${esc(nota.categoria)}</div>
                                <div class="nota-card-numero">Carregamento ${esc(nota.carregamento)}</div>
                            </div>
                            <div class="nota-card-status">
                                <span class="status-badge ${statusClass}">${esc(nota.status)}</span>
                            </div>
                        </div>
                        <div class="nota-card-body">
                            <div class="nota-card-field">
                                <div class="nota-card-label">Data</div>
                                <div class="nota-card-value">${formatDate(nota.data)}</div>
                            </div>
                            <div class="nota-card-field">
                                <div class="nota-card-label">Valor</div>
                                <div class="nota-card-value">${formatCurrencyDisplay(nota.valor)}</div>
                            </div>
                            ${nota.temperatura ? `
                                <div class="nota-card-field">
                                    <div class="nota-card-label">Temperatura</div>
                                    <div class="nota-card-value">${esc(nota.temperatura)}</div>
                                </div>
                            ` : ''}
                        </div>
                        <div class="nota-card-actions">
                            ${acatadaCheckboxHTML(nota, true)}
                            <button class="btn btn-secondary btn-sm" onclick="editEntregaCD('${nota.id}')">
                                <i class="fas fa-edit"></i> Editar
                            </button>
                            ${isAdmin ? `
                                <button class="btn btn-danger btn-sm" onclick="confirmDelete('${nota.id}')">
                                    <i class="fas fa-trash"></i> Excluir
                                </button>
                            ` : ''}
                        </div>
                    </div>`;
                }

                return `
                    <div class="nota-card" data-id="${nota.id}">
                        <div class="nota-card-header">
                            <div class="nota-card-title">
                                <div class="nota-card-fornecedor">${esc(nota.fornecedor)}</div>
                                <div class="nota-card-numero">NF ${formatNFNumber(nota.numero_nf)}</div>
                            </div>
                            <div class="nota-card-status">
                                <span class="status-badge ${statusClass}">${esc(nota.status)}</span>
                            </div>
                        </div>
                        <div class="nota-card-body">
                            <div class="nota-card-field">
                                <div class="nota-card-label">Data</div>
                                <div class="nota-card-value">${formatDate(nota.data)}</div>
                            </div>
                            <div class="nota-card-field">
                                <div class="nota-card-label">Valor</div>
                                <div class="nota-card-value">${formatCurrencyDisplay(nota.valor)}</div>
                            </div>
                            <div class="nota-card-field">
                                <div class="nota-card-label">Chegada</div>
                                <div class="nota-card-value">${esc(nota.hora_chegada)|| '-'}</div>
                            </div>
                            <div class="nota-card-field">
                                <div class="nota-card-label">Saída</div>
                                <div class="nota-card-value">${esc(nota.hora_saida)|| '-'}</div>
                            </div>
                            ${nota.temperatura ? `
                                <div class="nota-card-field">
                                    <div class="nota-card-label">Temperatura</div>
                                    <div class="nota-card-value">${esc(nota.temperatura)}</div>
                                </div>
                            ` : ''}
                            ${nota.observacao ? `
                                <div class="nota-card-field full-width">
                                    <div class="nota-card-label">Observação</div>
                                    <div class="nota-card-value">${esc(nota.observacao)}</div>
                                </div>
                            ` : ''}
                        </div>
                        <div class="nota-card-actions">
                            ${acatadaCheckboxHTML(nota, true)}
                            <button class="btn btn-secondary btn-sm" onclick="editNotaFiscal('${nota.id}')">
                                <i class="fas fa-edit"></i> Editar
                            </button>
                            ${isAdmin ? `
                                <button class="btn btn-danger btn-sm" onclick="confirmDelete('${nota.id}')">
                                    <i class="fas fa-trash"></i> Excluir
                                </button>
                            ` : ''}
                        </div>
                    </div>
                `;
            }).join('');
        }
    }
}

function updatePaginationUI(total, totalPages) {
    const paginationRange = document.getElementById('paginationRange');
    const paginationTotal = document.getElementById('paginationTotal');
    const pageNumbers = document.getElementById('pageNumbers');
    const prevPage = document.getElementById('prevPage');
    const nextPage = document.getElementById('nextPage');

    if (total === 0) {
        paginationRange.textContent = '0-0';
        paginationTotal.textContent = '0';
        return;
    }

    const start = (currentPage - 1) * recordsPerPage + 1;
    const end = Math.min(currentPage * recordsPerPage, total);
    paginationRange.textContent = `${start}-${end}`;
    paginationTotal.textContent = total;

    prevPage.disabled = currentPage === 1;
    nextPage.disabled = currentPage === totalPages;

    // Gerar números de página
    let pages = [];
    if (totalPages <= 5) {
        for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
        if (currentPage <= 3) {
            pages = [1, 2, 3, '...', totalPages];
        } else if (currentPage >= totalPages - 2) {
            pages = [1, '...', totalPages - 2, totalPages - 1, totalPages];
        } else {
            pages = [1, '...', currentPage, '...', totalPages];
        }
    }

    pageNumbers.innerHTML = pages.map(p => {
        if (p === '...') return `<span class="pagination-ellipsis">...</span>`;
        return `<button class="page-num ${p === currentPage ? 'active' : ''}" onclick="changePage(${p}, this)">${p}</button>`;
    }).join('');
}

function changePage(page, btn) {
    currentPage = parseInt(page);
    loadNotasFiscais(btn);
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Ordenação
function handleSort(column) {
    if (currentSortColumn === column) {
        currentSortDirection = currentSortDirection === 'asc' ? 'desc' : 'asc';
    } else {
        currentSortColumn = column;
        currentSortDirection = column === 'data' ? 'desc' : 'asc';
    }

    renderTableHead();

    applyFilters();
}

function sortNotas(notas, column, direction) {
    return notas.sort((a, b) => {
        let aVal = a[column];
        let bVal = b[column];

        if (aVal === null || aVal === undefined) return direction === 'asc' ? 1 : -1;
        if (bVal === null || bVal === undefined) return direction === 'asc' ? -1 : 1;

        if (column === 'valor') {
            aVal = parseFloat(aVal);
            bVal = parseFloat(bVal);
        } else if (column === 'numero_nf') {
            aVal = aVal.toString();
            bVal = bVal.toString();
        } else if (typeof aVal === 'string') {
            aVal = aVal.toLowerCase();
            bVal = bVal.toLowerCase();
        }

        let comparison = 0;
        if (aVal > bVal) comparison = 1;
        if (aVal < bVal) comparison = -1;

        return direction === 'asc' ? comparison : -comparison;
    });
}

// Modals
function openNewNFModal() {
    editingNFId = null;
    document.getElementById('modalTitle').textContent = 'Nova Nota Fiscal';
    document.getElementById('statusGroup').style.display = 'none';
    nfForm.reset();
    nfModal.classList.add('active');
    document.body.classList.add('modal-open');
}

async function editNotaFiscal(id) {
    editingNFId = id;
    const nota = notasFiscais.find(n => n.id === id);

    if (!nota) return;

    document.getElementById('modalTitle').textContent = isAdmin ? 'Editar Nota Fiscal' : 'Atualizar Nota Fiscal';
    document.getElementById('nfId').value = nota.id;
    document.getElementById('nfData').value = nota.data;
    document.getElementById('nfFornecedor').value = nota.fornecedor;
    document.getElementById('nfNumero').value = formatNFNumber(nota.numero_nf);
    document.getElementById('nfValor').value = formatCurrencyDisplay(nota.valor);
    document.getElementById('nfHoraChegada').value = nota.hora_chegada || '';
    document.getElementById('nfTemperatura').value = nota.temperatura || '';
    document.getElementById('nfHoraSaida').value = nota.hora_saida || '';
    document.getElementById('nfObservacao').value = nota.observacao || '';
    document.getElementById('nfStatus').value = nota.status;
    document.getElementById('statusGroup').style.display = isAdmin ? 'flex' : 'none';

    // Campos bloqueados para fiscal (somente leitura)
    const fiscalReadonly = !isAdmin;
    const lockFields = ['nfData', 'nfFornecedor', 'nfNumero', 'nfValor', 'nfHoraChegada'];
    lockFields.forEach(fid => {
        const el = document.getElementById(fid);
        if (fiscalReadonly) {
            el.setAttribute('readonly', true);
            
        } else {
            el.removeAttribute('readonly');
            el.style.background = '';
            el.style.color = '';
            el.style.cursor = '';
        }
    });

    // Campos editáveis para fiscal
    const editableFields = ['nfTemperatura', 'nfHoraSaida'];
    editableFields.forEach(fid => {
        const el = document.getElementById(fid);
        el.removeAttribute('readonly');
        el.style.background = '';
        el.style.color = '';
        el.style.cursor = '';
    });

    nfModal.classList.add('active');
    document.body.classList.add('modal-open');
}

// ===== Entregas do CD =====
function openNewCDModal() {
    editingCDId = null;
    document.getElementById('cdModalTitle').textContent = 'Nova Entrega do CD';
    document.getElementById('cdStatusGroup').style.display = 'none';
    const form = document.getElementById('cdForm');
    form.reset();
    ['cdData', 'cdCategoria', 'cdCarregamento', 'cdValor'].forEach(fid => document.getElementById(fid).removeAttribute('readonly'));
    document.getElementById('cdData').value = new Date().toLocaleDateString('en-CA');
    document.getElementById('cdModal').classList.add('active');
    document.body.classList.add('modal-open');
}

function editEntregaCD(id) {
    editingCDId = id;
    const item = notasFiscais.find(n => n.id === id);
    if (!item) return;
    document.getElementById('cdModalTitle').textContent = isAdmin ? 'Editar Entrega do CD' : 'Atualizar Entrega do CD';
    document.getElementById('cdId').value = item.id;
    document.getElementById('cdData').value = item.data;
    document.getElementById('cdCategoria').value = item.categoria || '';
    document.getElementById('cdCarregamento').value = item.carregamento || '';
    document.getElementById('cdTemperatura').value = item.temperatura || '';
    document.getElementById('cdValor').value = formatCurrencyDisplay(item.valor);
    document.getElementById('cdStatus').value = item.status;
    document.getElementById('cdStatusGroup').style.display = isAdmin ? 'flex' : 'none';
    // Fiscal só atualiza a temperatura, como nas notas de fornecedores
    ['cdData', 'cdCategoria', 'cdCarregamento', 'cdValor'].forEach(fid => {
        const el = document.getElementById(fid);
        if (!isAdmin) el.setAttribute('readonly', true);
        else el.removeAttribute('readonly');
    });
    document.getElementById('cdModal').classList.add('active');
    document.body.classList.add('modal-open');
}

function closeCDModal() {
    document.getElementById('cdModal').classList.remove('active');
    editingCDId = null;
    document.getElementById('cdForm').reset();
    if (!confirmModal.classList.contains('active') && !nfModal.classList.contains('active')) {
        document.body.classList.remove('modal-open');
    }
}

async function handleCDSubmit(e) {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    if (submitBtn.disabled) return;
    const doneSave = setBtnLoading(submitBtn, editingCDId ? 'Atualizando...' : 'Salvando...');
    const formData = {
        data: document.getElementById('cdData').value,
        categoria: document.getElementById('cdCategoria').value.trim(),
        carregamento: document.getElementById('cdCarregamento').value.trim(),
        temperatura: document.getElementById('cdTemperatura').value.trim() || null,
        valor: parseCurrency(document.getElementById('cdValor').value),
        fiscal_nome: currentUser.nome,
        fiscal_id: currentUser.id != null ? String(currentUser.id) : null
    };
    try {
        if (editingCDId) {
            if (isAdmin) formData.status = document.getElementById('cdStatus').value;
            const { error } = await supabaseClient.from('entregas_cd').update(formData).eq('id', editingCDId);
            if (error) throw error;
        } else {
            formData.status = 'Não Acatada';
            const { error } = await supabaseClient.from('entregas_cd').insert([formData]);
            if (error) throw error;
        }
        closeCDModal();
        doneSave();
        showToast('Entrega do CD salva.');
        await loadNotasFiscais();
    } catch (error) {
        doneSave();
        console.error('Erro ao salvar entrega do CD:', error);
        if (isMissingCDTable(error)) {
            showAlertModal('A tabela do CD ainda não foi criada no Supabase. Rode o arquivo entregas-cd.sql no SQL Editor uma vez e tente de novo.', 'Falta um passo', 'error');
        } else {
            showToast('Erro ao salvar entrega do CD', 'error');
        }
    }
}

function closeNFModal() {
    nfModal.classList.remove('active');
    editingNFId = null;
    nfForm.reset();
    if (!confirmModal.classList.contains('active') && !document.getElementById('cdModal').classList.contains('active')) {
        document.body.classList.remove('modal-open');
    }
}

function confirmDelete(id) {
    deleteNFId = id;
    deleteView = currentView;
    document.getElementById('confirmText').textContent = deleteView === 'cd'
        ? 'Tem certeza que deseja excluir esta entrega do CD?'
        : 'Tem certeza que deseja excluir esta nota fiscal?';
    confirmModal.classList.add('active');
    document.body.classList.add('modal-open');
}

function closeConfirmModal() {
    confirmModal.classList.remove('active');
    deleteNFId = null;
    if (!nfModal.classList.contains('active')) {
        document.body.classList.remove('modal-open');
    }
}

// Submit form
async function handleNFSubmit(e) {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    if (submitBtn.disabled) return;
    const doneSave = setBtnLoading(submitBtn, editingNFId ? 'Atualizando...' : 'Salvando...');

    const formData = {
        data: document.getElementById('nfData').value,
        fornecedor: document.getElementById('nfFornecedor').value,
        numero_nf: document.getElementById('nfNumero').value.replace(/\./g, ''),
        valor: parseCurrency(document.getElementById('nfValor').value),
        hora_chegada: document.getElementById('nfHoraChegada').value,
        temperatura: document.getElementById('nfTemperatura').value || null,
        hora_saida: document.getElementById('nfHoraSaida').value || null,
        observacao: document.getElementById('nfObservacao').value || null,
        fiscal_nome: currentUser.nome,
        fiscal_id: currentUser.id
    };

    try {
        if (editingNFId) {
            formData.status = document.getElementById('nfStatus').value;

            const { error } = await supabaseClient
                .from('notas_fiscais')
                .update(formData)
                .eq('id', editingNFId);

            if (error) throw error;
            console.log('✅ Nota fiscal atualizada');
        } else {
            formData.status = 'Não Acatada';

            const { error } = await supabaseClient
                .from('notas_fiscais')
                .insert([formData]);

            if (error) throw error;
            console.log('✅ Nova nota fiscal criada');
        }

        closeNFModal();
        doneSave();
        showToast('Nota fiscal salva.');
        await loadNotasFiscais();

    } catch (error) {
        doneSave();
        console.error('Erro ao salvar nota fiscal:', error);
        showToast('Erro ao salvar nota fiscal', 'error');
    }
}

// Deletar
async function deleteNotaFiscal() {
    const deleteBtn = document.getElementById('confirmDeleteBtn');
    if (!deleteNFId || deleteBtn.disabled) return;

    // ✅ usa a variável correta
    if (!isAdmin) {
        showAlertModal('Você não tem permissão para excluir notas fiscais.', 'Aviso', 'error');
        return;
    }

    const doneDelete = setBtnLoading(deleteBtn, 'Excluindo...');
    try {
        const { error } = await supabaseClient
            .from(deleteView === 'cd' ? 'entregas_cd' : 'notas_fiscais')
            .delete()
            .eq('id', deleteNFId);

        if (error) throw error;

        console.log('✅ Nota fiscal excluída');
        closeConfirmModal();
        doneDelete();
        showToast(deleteView === 'cd' ? 'Entrega do CD excluída.' : 'Nota fiscal excluída.');
        await loadNotasFiscais();

    } catch (error) {
        doneDelete();
        console.error('Erro ao excluir nota fiscal:', error);
        showToast('Erro ao excluir nota fiscal', 'error');
    }
}

// Filtros (executados no banco)
function applyFilters() {
    currentPage = 1;
    loadNotasFiscais();
}

function clearFilters(btn) {
    document.getElementById('filterFornecedor').value = '';
    document.getElementById('filterNF').value = '';
    document.getElementById('filterData').value = '';
    document.getElementById('filterStatus').value = '';

    clearRangeState();
    loadNotasFiscais(btn, 'Limpando...');
}

// Avisos em modal, no padrao visual do sistema
function showToast(msg, tipo = 'success') {
    const clean = String(msg).replace(/^[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F\s]+/u, '');
    if (tipo === 'error') return showAlertModal(clean, 'Erro', 'error');
    return window.showToastPadrao(clean, tipo);
}

// ========================================
// EXPORTAR RELATÓRIO PROFISSIONAL
// ========================================
function ensureHtml2Canvas() {
    if (window.html2canvas) return Promise.resolve();
    return new Promise((ok, fail) => {
        const sc = document.createElement('script');
        sc.src = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
        sc.onload = ok; sc.onerror = () => fail(new Error('html2canvas'));
        document.head.appendChild(sc);
    });
}

async function exportReport() {
    if (exportReportBtn.disabled) return;
    await withBtnLoading(exportReportBtn, 'Gerando...', exportReportInterno);
}
// CD não acatado entra no relatório junto: respeita o período do filtro
// (sem período, traz todos os pendentes). Se a tabela ainda não existir,
// o relatório de fornecedores sai mesmo assim.
async function fetchCDNaoAcatadas(aplicarFiltrosCD) {
    try {
        const all = [];
        const PAGE = 1000;
        for (let from = 0; ; from += PAGE) {
            let q = supabaseClient.from('entregas_cd')
                .select('id,data,categoria,carregamento,temperatura,valor,status')
                .eq('status', 'Não Acatada')
                .order('data', { ascending: true }).order('id')
                .range(from, from + PAGE - 1);
            if (rangeStart && rangeEnd) q = q.gte('data', rangeStart).lte('data', rangeEnd);
            if (aplicarFiltrosCD) {
                const cat = document.getElementById('filterFornecedor').value.trim();
                const car = document.getElementById('filterNF').value.trim();
                if (cat) q = q.ilike('categoria', `%${cat.replace(/[%_\\]/g, '\\$&')}%`);
                if (car) q = q.ilike('carregamento', `%${car.replace(/[%_\\]/g, '\\$&')}%`);
            }
            const { data, error } = await q;
            if (error) throw error;
            all.push(...(data || []));
            if (!data || data.length < PAGE) break;
        }
        return { items: all, error: null };
    } catch (error) {
        console.error('Erro ao buscar CD não acatado para o relatório:', error);
        return { items: [], error };
    }
}

async function exportReportInterno() {
    const isCDView = currentView === 'cd';
    const notas  = [];

    if (isCDView) {
        notasFiscais.forEach(n => notas.push({
            data: formatDate(n.data), categoria: n.categoria || '',
            carregamento: n.carregamento || '', temperatura: n.temperatura || '-',
            valor: formatCurrencyDisplay(n.valor), status: n.status
        }));
    }

    const linhas = isCDView ? [] : document.querySelectorAll('#notasTableBody tr');
    linhas.forEach(tr => {
        const tds = tr.querySelectorAll('td');
        if (tds.length === 0) return;
        const rowId       = tr.getAttribute('data-id');
        const notaOrig    = notasFiscais.find(n => n.id === rowId);
        const statusReal  = notaOrig ? notaOrig.status
                          : (tds[8]?.querySelector('.status-badge')?.innerText?.trim() || '');
        notas.push({
            data:       tds[0]?.innerText?.trim() || '',
            fornecedor: tds[1]?.innerText?.trim() || '',
            numero_nf:  tds[2]?.innerText?.trim() || '',
            valor:      tds[3]?.innerText?.trim() || '',
            status:     statusReal
        });
    });

    const cdPendentes = await fetchCDNaoAcatadas(isCDView);
    if (notas.length === 0 && (isCDView || cdPendentes.items.length === 0)) {
        showToast(isCDView ? 'Nenhuma entrega do CD para exportar.' : 'Nenhuma nota para exportar.', 'info');
        return;
    }

    const hoje      = new Date().toLocaleDateString('pt-BR');
    const valorTotal = notas.reduce((acc, n) => {
        return acc + (parseFloat(n.valor.replace(/[R$\s.]/g, '').replace(',', '.')) || 0);
    }, 0);
    const qtdAcatadas    = notas.filter(n => n.status === 'Acatada').length;
    const qtdNaoAcatadas = notas.filter(n => n.status === 'Não Acatada').length;
    const qtdDevolvidas  = notas.filter(n => n.status === 'Devolvida').length;

    // Período selecionado no filtro
    const periodoFiltro = (() => {
        if (rangeStart && rangeEnd && rangeStart !== rangeEnd)
            return `${formatDate(rangeStart)} a ${formatDate(rangeEnd)}`;
        if (rangeStart)
            return formatDate(rangeStart);
        return 'Todas as datas';
    })();

    // Cores do sistema (padrão visual atual)
    const C = {
        sec: '#22406B',
        onSec: '#F4F6F7',
        acc: '#FF9F1C',
        text: '#22406B',
        muted: '#4D6283',
        paper: '#ffffff',
        bg: '#F4F6F7',
        line: 'rgba(34,64,107,0.16)',
        okBg: '#E3F4EA', okFg: '#14663B',
        pendBg: 'rgba(255,159,28,0.22)', pendFg: '#7A4300',
        badBg: '#FBE4E1', badFg: '#A3261B'
    };

    function statusStyle(s) {
        if (s === 'Acatada')     return { bg: C.okBg, color: C.okFg };
        if (s === 'Não Acatada') return { bg: C.pendBg, color: C.pendFg };
        if (s === 'Devolvida')   return { bg: C.badBg, color: C.badFg };
        return { bg: C.bg, color: C.sec };
    }

    const valorFmt = 'R$ ' + valorTotal.toFixed(2).replace('.', ',').replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1.');

    const reportHTML = `
        <div id="relatorioContainer" style="
            font-family:'Segoe UI',Arial,sans-serif;
            background:${C.paper};
            width:900px;
            padding:40px 48px;
            box-sizing:border-box;
            color:${C.text};
        ">
            <!-- Cabeçalho -->
            <div style="display:flex;align-items:flex-start;justify-content:space-between;
                        margin-bottom:32px;padding-bottom:24px;border-bottom:3px solid ${C.sec};">
                <div>
                    <h1 style="margin:0;font-size:22px;font-weight:700;color:${C.sec};">
                        ${isCDView ? 'Relatório de Entregas do CD' : 'Relatório de Notas Fiscais'}
                    </h1>
                    <p style="margin:6px 0 0;font-size:12px;color:${C.muted};">
                        Gerado em ${hoje} &nbsp;|&nbsp;
                        <strong style="color:${C.sec};">Período: ${periodoFiltro}</strong>
                    </p>
                </div>
                <div style="text-align:right;font-size:13px;color:${C.muted};">
                    <strong style="font-size:14px;color:${C.text};">
                        ${notas.length} ${isCDView ? (notas.length === 1 ? 'entrega' : 'entregas') : (notas.length === 1 ? 'nota' : 'notas')}
                    </strong><br>
                    Valor total:
                    <strong style="color:${C.text};">${valorFmt}</strong>
                </div>
            </div>

            <!-- Cards resumo -->
            <div style="display:grid;grid-template-columns:repeat(${isCDView ? 3 : 4},1fr);gap:12px;margin-bottom:32px;">
                <div style="background:${C.bg};border:1px solid ${C.line};border-radius:12px;padding:14px;text-align:center;">
                    <div style="font-size:24px;font-weight:700;color:${C.sec};">${notas.length}</div>
                    <div style="font-size:11px;color:${C.muted};margin-top:4px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;">Total</div>
                </div>
                <div style="background:${C.okBg};border:1px solid rgba(20,102,59,.2);border-radius:12px;padding:14px;text-align:center;">
                    <div style="font-size:24px;font-weight:700;color:${C.okFg};">${qtdAcatadas}</div>
                    <div style="font-size:11px;color:${C.okFg};margin-top:4px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;">Acatadas</div>
                </div>
                <div style="background:${C.pendBg};border:1px solid rgba(122,67,0,.2);border-radius:12px;padding:14px;text-align:center;">
                    <div style="font-size:24px;font-weight:700;color:${C.pendFg};">${qtdNaoAcatadas}</div>
                    <div style="font-size:11px;color:${C.pendFg};margin-top:4px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;">Não Acatadas</div>
                </div>
                ${isCDView ? '' : `<div style="background:${C.badBg};border:1px solid rgba(163,38,27,.2);border-radius:12px;padding:14px;text-align:center;">
                    <div style="font-size:24px;font-weight:700;color:${C.badFg};">${qtdDevolvidas}</div>
                    <div style="font-size:11px;color:${C.badFg};margin-top:4px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;">Devolvidas</div>
                </div>`}
            </div>

            <!-- Tabela -->
            ${notas.length ? `<table style="width:100%;border-collapse:collapse;font-size:12px;">
                <thead>
                    <tr style="background:${C.sec};">
                        ${isCDView ? `
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;width:78px;border-radius:8px 0 0 0;">Data</th>
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;">Categoria</th>
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;width:110px;">Carregamento</th>
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;width:80px;">Temp.</th>
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;width:105px;">Valor</th>
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;width:110px;border-radius:0 8px 0 0;">Status</th>` : `
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;width:78px;border-radius:8px 0 0 0;">Data</th>
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;">Fornecedor</th>
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;width:80px;">Nº NF</th>
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;width:105px;">Valor</th>
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;width:110px;border-radius:0 8px 0 0;">Status</th>`}
                    </tr>
                </thead>
                <tbody>
                    ${notas.map((n, i) => {
                        const bg = i % 2 === 0 ? C.paper : C.bg;
                        const st = statusStyle(n.status);
                        const badge = `<span style="background:${st.bg};color:${st.color};padding:3px 9px;border-radius:999px;font-size:10px;font-weight:700;white-space:nowrap;display:inline-block;">${esc(n.status)}</span>`;
                        return isCDView ? `
                            <tr style="background:${bg};">
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};color:${C.muted};text-align:center;">${esc(n.data)}</td>
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};color:${C.text};font-weight:500;">${esc(n.categoria)}</td>
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};color:${C.muted};text-align:center;">${esc(n.carregamento)}</td>
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};color:${C.muted};text-align:center;">${esc(n.temperatura)}</td>
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};text-align:right;color:${C.text};font-weight:600;">${esc(n.valor)}</td>
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};text-align:center;">${badge}</td>
                            </tr>` : `
                            <tr style="background:${bg};">
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};color:${C.muted};text-align:center;">${esc(n.data)}</td>
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};color:${C.text};font-weight:500;">${esc(n.fornecedor)}</td>
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};color:${C.muted};text-align:center;">${esc(n.numero_nf)}</td>
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};text-align:right;color:${C.text};font-weight:600;">${esc(n.valor)}</td>
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};text-align:center;">${badge}</td>
                            </tr>`;
                    }).join('')}
                </tbody>
            </table>` : ''}

            ${!isCDView && cdPendentes.items.length ? `
            <h2 style="margin:28px 0 12px;font-size:16px;font-weight:700;color:${C.sec};">CD - Não acatadas (${cdPendentes.items.length})</h2>
            <table style="width:100%;border-collapse:collapse;font-size:12px;">
                <thead>
                    <tr style="background:${C.sec};">
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;width:78px;border-radius:8px 0 0 0;">Data</th>
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;">Descrição</th>
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;width:120px;">Carregamento</th>
                        <th style="padding:11px 8px;text-align:center;color:${C.onSec};font-weight:600;width:105px;border-radius:0 8px 0 0;">Valor</th>
                    </tr>
                </thead>
                <tbody>
                    ${cdPendentes.items.map((n, i) => `
                            <tr style="background:${i % 2 === 0 ? C.paper : C.bg};">
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};color:${C.muted};text-align:center;">${formatDate(n.data)}</td>
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};color:${C.text};font-weight:500;">${esc(n.categoria)}</td>
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};color:${C.muted};text-align:center;">${esc(n.carregamento)}</td>
                                <td style="padding:9px 8px;border-bottom:1px solid ${C.line};text-align:right;color:${C.text};font-weight:600;">${formatCurrencyDisplay(n.valor)}</td>
                            </tr>`).join('')}
                </tbody>
            </table>` : ''}

            <!-- Acento inferior -->
            <div style="margin-top:28px;height:4px;border-radius:4px;background:linear-gradient(90deg,${C.sec} 0%,${C.acc} 100%);"></div>

            <!-- Rodapé -->
            <div style="margin-top:16px;font-size:11px;color:${C.muted};text-align:center;">
                Relatório gerado automaticamente pelo sistema de Controle de Notas Fiscais
            </div>
        </div>`;

    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'position:fixed;left:-9999px;top:0;z-index:-1;';
    wrapper.innerHTML = reportHTML;
    document.body.appendChild(wrapper);
    const container = wrapper.querySelector('#relatorioContainer');


    try {
        await ensureHtml2Canvas();
        const canvas = await html2canvas(container, {
            scale: 2, backgroundColor: '#ffffff',
            useCORS: true, logging: false,
            width: container.offsetWidth, height: container.offsetHeight
        });
        const link = document.createElement('a');
        link.download = `relatorio-nf-${new Date().toISOString().split('T')[0]}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
    } catch (err) {
        console.error('Erro ao gerar relatório:', err);
        showSnackbar('Erro ao gerar o relatório.', 'Tentar novamente', exportReport);
        document.body.removeChild(wrapper);
        return;
    }

    document.body.removeChild(wrapper);

    const naoAcatadas = notas.filter(n => n.status === 'Não Acatada');
    const listaCD = cdPendentes.items.map(n =>
        `• ${formatDate(n.data)} — ${n.categoria} — Carregamento ${n.carregamento} — ${formatCurrencyDisplay(n.valor)}`
    ).join('\n');
    let textoWA;
    if (isCDView) {
        textoWA = cdPendentes.items.length === 0
            ? `📋 *Entregas do CD*\n📅 ${hoje}\n📆 Período: ${periodoFiltro}\n\n✅ Nenhuma entrega do CD *Não Acatada* no período.`
            : `📋 *Entregas do CD*\n📅 ${hoje}\n📆 Período: ${periodoFiltro}\n❌ *Não Acatadas (${cdPendentes.items.length}):*\n\n${listaCD}`;
    } else if (naoAcatadas.length === 0 && cdPendentes.items.length === 0) {
        textoWA =
`📋 *Controle de Notas Fiscais*
📅 ${hoje}
📆 Período: ${periodoFiltro}

✅ Nenhuma nota *Não Acatada* no período.`;
    } else if (naoAcatadas.length === 0 && cdPendentes.items.length) {
        textoWA =
`📋 *Controle de Notas Fiscais*
📅 ${hoje}
📆 Período: ${periodoFiltro}

✅ Nenhuma nota de fornecedor *Não Acatada* no período.

🚚 *CD - Não acatadas (${cdPendentes.items.length}):*

${listaCD}`;
    } else {
        const listaNao = naoAcatadas.map(n =>
            `• NF ${n.numero_nf} — ${n.fornecedor} — ${n.valor}`
        ).join('\n');
        textoWA =
`📋 *Controle de Notas Fiscais*
📅 ${hoje}
📆 Período: ${periodoFiltro}
❌ *Não Acatadas (${naoAcatadas.length}):*

${listaNao}`;
        if (cdPendentes.items.length) {
            textoWA += `\n\n🚚 *CD - Não acatadas (${cdPendentes.items.length}):*\n\n${listaCD}`;
        }
    }

    try {
        await navigator.clipboard.writeText(textoWA);
        if (cdPendentes.error) showToast('Relatório salvo, mas o CD não entrou: tabela ainda não criada.', 'info');
        else showToast('✅ Relatório salvo e texto copiado para o WhatsApp!', 'success');
    } catch {
        showToast('✅ Relatório salvo! (texto não pôde ser copiado)', 'success');
    }
}

// ========================================
// CONFERÊNCIA DE ACATAMENTO POR PLANILHA
// Regra: se a linha tem número diferente de 0 em "NF Produtor", vale só
// ele e o "Número Dcto" da mesma linha é desconsiderado. Sem número em
// "NF Produtor" (0 ou vazio), vale o "Número Dcto".
// Consulta só as notas "Não Acatada" do sistema, de qualquer data (uma
// nota do dia 08 pode ser acatada na conferência do dia 10). Só nota
// "Não Acatada" vira "Acatada". "Devolvida" não muda e nota que não está
// na planilha fica "Não Acatada". "Não Acatadas" lista todas as
// pendentes ("Não Acatada") sem nota na planilha, de qualquer data.
// Número "0" na planilha é ignorado. Os números da planilha que não
// estão entre as pendentes são checados um a um no sistema, só para
// saber se já estavam acatados/devolvidos ou se não existem.
// ========================================
let acatamentoState = null;
let acatamentoResumoTexto = '';

function ensureXLSX() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((ok, fail) => {
        const sc = document.createElement('script');
        sc.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
        sc.onload = ok; sc.onerror = () => fail(new Error('xlsx'));
        document.head.appendChild(sc);
    });
}

function normalizeNF(v) {
    if (v === null || v === undefined) return '';
    const digits = String(v).replace(/\D/g, '');
    if (!digits || /^0+$/.test(digits)) return '';
    return digits.replace(/^0+(?=\d)/, '');
}

function normalizeHeader(v) {
    return String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase().replace(/\s+/g, ' ').trim();
}

function dateToISO(v) {
    if (v === null || v === undefined || v === '') return '';
    if (v instanceof Date && !isNaN(v)) {
        return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
    }
    if (typeof v === 'number') {
        const d = new Date(Math.round((v - 25569) * 86400 * 1000));
        return isNaN(d) ? '' : d.toISOString().slice(0, 10);
    }
    const s = String(v).trim();
    let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (m) return m[3] + '-' + m[2] + '-' + m[1];
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return s.slice(0, 10);
    return '';
}

async function fetchAllNotasForAcatamento() {
    // Só as pendentes, de qualquer data: uma nota do dia 08 pode ser
    // acatada na conferência do dia 10.
    const all = [];
    const PAGE = 1000;
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabaseClient
            .from('notas_fiscais')
            .select('id,data,fornecedor,numero_nf,status')
            .eq('status', 'Não Acatada')
            .order('data', { ascending: false })
            .range(from, from + PAGE - 1);
        if (error) throw error;
        all.push(...(data || []));
        if (!data || data.length < PAGE) break;
    }
    return all;
}

// Checagem pontual, só dos números da planilha que não estavam entre
// as pendentes: distingue "já acatada/devolvida" de "sem nota no sistema".
async function fetchNotasByNumbers(numbers) {
    if (!numbers.length) return [];
    let q = supabaseClient.from('notas_fiscais')
        .select('id,data,fornecedor,numero_nf,status')
        .in('numero_nf', numbers);
    let { data, error } = await q;
    if (error && error.code === '42883') {
        ({ data, error } = await supabaseClient.from('notas_fiscais')
            .select('id,data,fornecedor,numero_nf,status')
            .in('numero_nf', numbers.map(Number)));
    }
    if (error) throw error;
    return data || [];
}

function openAcatamentoModal() {
    document.getElementById('acatamentoModal').classList.add('active');
    document.body.classList.add('modal-open');
}

function closeAcatamentoModal() {
    document.getElementById('acatamentoModal').classList.remove('active');
    if (!nfModal.classList.contains('active') && !confirmModal.classList.contains('active')) {
        document.body.classList.remove('modal-open');
    }
    const fileInput = document.getElementById('acatamentoFile');
    if (fileInput) fileInput.value = '';
}

function setAcatamentoMode(mode) {
    const show = (id, visible) => { const el = document.getElementById(id); if (el) el.style.display = visible ? '' : 'none'; };
    show('acatamentoCancelBtn', mode === 'preview');
    show('acatamentoConfirmBtn', mode === 'preview');
    show('acatamentoCopyBtn', mode === 'result');
    show('acatamentoOkBtn', mode === 'result');
}

function acatamentoListHTML(title, items, emptyText) {
    if (!items.length) return '<div class="acatamento-section"><h4>' + esc(title) + '</h4><p class="text-muted">' + esc(emptyText) + '</p></div>';
    const shown = items.slice(0, 50);
    const extra = items.length - shown.length;
    return '<div class="acatamento-section"><h4>' + esc(title) + ' (' + items.length + ')</h4>' +
        '<div class="acatamento-lista">' + shown.map(i => '<div>' + esc(i) + '</div>').join('') + '</div>' +
        (extra > 0 ? '<p class="text-muted">+ ' + extra + ' outras</p>' : '') + '</div>';
}

function formatAcatamentoItem(n) {
    return 'NF ' + formatNFNumber(n.numero_nf) +
        (n.fornecedor ? ' - ' + n.fornecedor : '') +
        (n.data ? ' - ' + formatDate(n.data) : '');
}

// Cards clicáveis: clicar traz a relação das notas daquela categoria,
// com data, número e fornecedor.
function renderAcatamentoCards(body, introHTML, categories) {
    body.innerHTML = introHTML +
        '<div class="acatamento-counts">' +
        categories.map(c =>
            '<button type="button" class="acatamento-count acatamento-card" data-key="' + c.key + '">' +
            '<b>' + c.items.length + '</b><span>' + esc(c.label) + '</span></button>'
        ).join('') +
        '</div><div id="acatamentoDetail"></div>';
    const detail = body.querySelector('#acatamentoDetail');
    const cards = [...body.querySelectorAll('.acatamento-card')];
    const select = key => {
        const cat = categories.find(c => c.key === key) || categories[0];
        cards.forEach(card => card.classList.toggle('active', card.dataset.key === cat.key));
        detail.innerHTML = acatamentoListHTML(cat.title, cat.items.map(formatAcatamentoItem), 'Nenhuma');
    };
    cards.forEach(card => card.addEventListener('click', () => select(card.dataset.key)));
    const initial = categories.find(c => c.key === 'sheetMissing' && c.items.length) ||
        categories.find(c => c.key === 'systemMissing' && c.items.length) ||
        categories[0];
    select(initial.key);
}

function renderAcatamentoPreview(s) {
    const body = document.getElementById('acatamentoBody');
    const confirmBtn = document.getElementById('acatamentoConfirmBtn');
    confirmBtn.textContent = s.toUpdate.length ? 'Marcar ' + s.toUpdate.length + (s.toUpdate.length === 1 ? ' nota como Acatada' : ' notas como Acatada') : 'Nada para marcar';
    confirmBtn.disabled = !s.toUpdate.length;
    renderAcatamentoCards(body,
        '<p class="acatamento-intro">Planilha <strong>' + esc(s.fileName) + '</strong> - ' + s.sheetNumbers.length + ' números na planilha, ' + s.totalNotas + ' notas Não Acatada consultadas.</p>',
        [
            { key: 'toUpdate', label: 'Serão acatadas', title: 'Serão acatadas', items: s.toUpdate },
            { key: 'already', label: 'Já acatadas', title: 'Já acatadas', items: s.already },
            { key: 'sheetMissing', label: 'Só no Flex', title: 'No Flex e sem nota no nosso controle', items: s.sheetMissing },
            { key: 'systemMissing', label: 'Não Acatadas', title: 'Foram recebidas, mas não foram acatadas', items: s.systemMissing }
        ]);
    setAcatamentoMode('preview');
    openAcatamentoModal();
}

function renderAcatamentoResult(s) {
    const body = document.getElementById('acatamentoBody');
    renderAcatamentoCards(body,
        '<p class="acatamento-intro"><strong>' + s.acatadasAgora + '</strong> ' + (s.acatadasAgora === 1 ? 'nota marcada' : 'notas marcadas') + ' como Acatada.</p>',
        [
            { key: 'acatadasAgora', label: 'Acatadas agora', title: 'Acatadas agora', items: s.acatadasList || [] },
            { key: 'already', label: 'Já acatadas', title: 'Já acatadas', items: s.already },
            { key: 'sheetMissing', label: 'Só no Flex', title: 'No Flex e sem nota no nosso controle', items: s.sheetMissing },
            { key: 'systemMissing', label: 'Não Acatadas', title: 'Foram recebidas, mas não foram acatadas', items: s.systemMissing },
            { key: 'falhas', label: 'Não atualizadas', title: 'Não foi possível atualizar', items: s.falhas }
        ]);
    setAcatamentoMode('result');
    openAcatamentoModal();
}

function buildAcatamentoResumo(s) {
    const hoje = new Date().toLocaleDateString('pt-BR');
    const linhas = [
        'Conferência de acatamento - ' + hoje,
        'Planilha: ' + s.fileName,
        '',
        'Acatadas agora: ' + s.acatadasAgora,
        'Já acatadas: ' + s.already.length,
        'No Flex e sem nota no nosso controle (' + s.sheetMissing.length + '): ' + (s.sheetMissing.length ? s.sheetMissing.map(formatAcatamentoItem).join(', ') : 'nenhuma'),
        'Foram recebidas, mas não foram acatadas (' + s.systemMissing.length + '): ' + (s.systemMissing.length ? s.systemMissing.map(formatAcatamentoItem).join(', ') : 'nenhuma')
    ];
    if (s.falhas.length) linhas.push('Não atualizadas (' + s.falhas.length + '): ' + s.falhas.map(formatAcatamentoItem).join(', '));
    return linhas.join('\n');
}

async function handleAcatamentoFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!isAdmin) { showAlertModal('Somente o administrador pode conferir o acatamento.', 'Aviso', 'error'); return; }
    const btn = document.getElementById('acatamentoBtn');
    await withBtnLoading(btn, 'Lendo...', async () => {
        try {
            await ensureXLSX();
            const buf = await file.arrayBuffer();
            const wb = XLSX.read(buf, { type: 'array', cellDates: true });
            const ws = wb.Sheets[wb.SheetNames[0]];
            if (!ws) throw new Error('Planilha vazia');
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
            let headerIdx = -1, colDcto = -1, colProd = -1, colMvto = -1, colRazao = -1;
            for (let i = 0; i < rows.length; i++) {
                const norm = (rows[i] || []).map(normalizeHeader);
                const d = norm.indexOf('numero dcto');
                const p = norm.indexOf('nf produtor');
                if (d >= 0 && p >= 0) {
                    headerIdx = i; colDcto = d; colProd = p; colMvto = norm.indexOf('mvto');
                    colRazao = ['razao social', 'fornecedor', 'nome do fornecedor', 'nome fornecedor', 'emitente']
                        .map(h => norm.indexOf(h)).find(c => c >= 0) ?? -1;
                    break;
                }
            }
            if (headerIdx < 0) {
                showAlertModal('Não encontrei as colunas Número Dcto e NF Produtor na planilha.', 'Planilha inválida', 'error');
                return;
            }
            const sheetSet = new Set();
            const sheetInfo = new Map();
            for (let i = headerIdx + 1; i < rows.length; i++) {
                const row = rows[i] || [];
                const fornecedor = colRazao >= 0 ? String(row[colRazao] ?? '').trim() : '';
                const data = colMvto >= 0 ? dateToISO(row[colMvto]) : '';
                // NF Produtor diferente de 0 manda: desconsidera o Número Dcto.
                const n = normalizeNF(row[colProd]) || normalizeNF(row[colDcto]);
                if (!n) continue;
                sheetSet.add(n);
                const info = sheetInfo.get(n) || { fornecedor: '', data: '' };
                if (fornecedor && !info.fornecedor) info.fornecedor = fornecedor;
                if (data && !info.data) info.data = data;
                sheetInfo.set(n, info);
            }
            const sheetNumbers = [...sheetSet].sort((a, b) => Number(a) - Number(b));
            if (!sheetNumbers.length) {
                showAlertModal('Nenhum número de NF válido nas colunas Número Dcto e NF Produtor.', 'Planilha inválida', 'error');
                return;
            }
            const notas = await fetchAllNotasForAcatamento();
            const byNumber = new Map();
            const addToByNumber = n => {
                const num = normalizeNF(n.numero_nf);
                if (!num) return;
                if (!byNumber.has(num)) byNumber.set(num, []);
                byNumber.get(num).push(n);
            };
            notas.forEach(addToByNumber);
            // Números da planilha que não estavam entre as pendentes:
            // checagem pontual para não confundir "já acatada" com "sem nota".
            const notPending = sheetNumbers.filter(num => !byNumber.has(num));
            (await fetchNotasByNumbers(notPending)).forEach(addToByNumber);
            const toUpdate = [], already = [], devolvidas = [];
            sheetNumbers.forEach(num => {
                (byNumber.get(num) || []).forEach(n => {
                    if (n.status === 'Não Acatada') toUpdate.push(n);
                    else if (n.status === 'Acatada') already.push(n);
                    else if (n.status === 'Devolvida') devolvidas.push(n);
                });
            });
            const sheetMissing = sheetNumbers
                .filter(num => !byNumber.has(num))
                .map(num => ({ numero_nf: num, fornecedor: (sheetInfo.get(num) || {}).fornecedor || '', data: (sheetInfo.get(num) || {}).data || '' }));
            const systemMissing = notas.filter(n =>
                n.status === 'Não Acatada' &&
                !sheetSet.has(normalizeNF(n.numero_nf))
            ).sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
            acatamentoState = { fileName: file.name, sheetNumbers, totalNotas: notas.length, toUpdate, already, devolvidas, sheetMissing, systemMissing, acatadasAgora: 0, acatadasList: [], falhas: [] };
            renderAcatamentoPreview(acatamentoState);
        } catch (err) {
            console.error('Erro na conferência de acatamento:', err);
            showSnackbar('Erro ao ler a planilha.', 'Tentar novamente', () => document.getElementById('acatamentoFile').click());
        }
    });
}

async function confirmAcatamento(btn) {
    const s = acatamentoState;
    if (!s || !s.toUpdate.length) return;
    await withBtnLoading(btn, 'Marcando...', async () => {
        let ok = 0;
        const falhas = [];
        const acatadasList = [];
        for (const nota of s.toUpdate) {
            const { error } = await supabaseClient.from('notas_fiscais').update({ status: 'Acatada' }).eq('id', nota.id);
            if (error) { console.error('Erro ao acatar NF', nota.numero_nf, error); falhas.push(nota); }
            else { ok++; acatadasList.push(nota); }
        }
        s.acatadasAgora = ok;
        s.acatadasList = acatadasList;
        s.falhas = falhas;
        acatamentoResumoTexto = buildAcatamentoResumo(s);
        closeAcatamentoModal();
        await loadNotasFiscais();
        if (falhas.length) showToast('Conferência feita, mas ' + falhas.length + ' não ' + (falhas.length === 1 ? 'foi atualizada' : 'foram atualizadas') + '.', 'info');
        else showToast(ok + (ok === 1 ? ' nota marcada como Acatada.' : ' notas marcadas como Acatada.'));
        renderAcatamentoResult(s);
    });
}

async function copyAcatamentoResumo(btn) {
    if (!acatamentoResumoTexto) return;
    try {
        await navigator.clipboard.writeText(acatamentoResumoTexto);
        showToast('Resumo copiado.');
    } catch {
        showToast('Não foi possível copiar o resumo', 'error');
    }
}

// Formatação
function formatCurrency(e) {
    let value = e.target.value.replace(/\D/g, '');
    value = (parseInt(value) / 100).toFixed(2);
    value = value.replace('.', ',');
    value = value.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1.');
    e.target.value = 'R$ ' + value;
}

function formatCurrencyDisplay(value) {
    if (!value) return 'R$ 0,00';
    const num = parseFloat(value);
    return 'R$ ' + num.toFixed(2).replace('.', ',').replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1.');
}

function parseCurrency(value) {
    if (!value) return 0;
    return parseFloat(value.replace(/[R$\s.]/g, '').replace(',', '.'));
}

function formatNF(e) {
    let value = e.target.value.replace(/\D/g, '');
    if (value.length > 3) {
        value = value.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    }
    e.target.value = value;
}

function formatNFNumber(value) {
    if (!value) return '';
    let numStr = value.toString().replace(/\./g, '');
    return numStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// ── RANGE DATE PICKER ────────────────────────────────────────────────────────
// O calendário é inserido no <body> para escapar de qualquer overflow:hidden
let selectedDates = [];
let rangeStart    = null;
let rangeEnd      = null;
let rcYear        = null;
let rcMonth       = null;
let rcIsOpen      = false;
let rcEl          = null; // referência ao elemento do calendário no DOM

function formatDate(d) {
    if (!d) return '';
    const [y, m, day] = d.split('-');
    return `${day}/${m}/${y}`;
}

// Garante que o elemento existe no body
function getRcEl() {
    if (!rcEl || !document.body.contains(rcEl)) {
        rcEl = document.createElement('div');
        rcEl.id = 'rangeCalendar';
        rcEl.className = 'range-calendar';
        document.body.appendChild(rcEl);
    }
    return rcEl;
}

function positionRcEl() {
    const btn  = document.getElementById('openDatePicker');
    const inp  = document.getElementById('filterData');
    const ref  = btn || inp;
    if (!ref) return;
    const rect = ref.getBoundingClientRect();
    const cal  = getRcEl();
    const calW = 272;
    let left = rect.left;
    // Não sair da tela pela direita
    if (left + calW > window.innerWidth - 8) left = window.innerWidth - calW - 8;
    cal.style.top  = (rect.bottom + window.scrollY + 4) + 'px';
    cal.style.left = (left + window.scrollX) + 'px';
}

function toggleRangeCal(e) {
    e.preventDefault();
    e.stopPropagation();
    if (rcIsOpen) { closeRangeCal(); return; }
    openRangeCal();
}

function openRangeCal() {
    const now = new Date();
    rcYear  = now.getFullYear();
    rcMonth = now.getMonth();
    const cal = getRcEl();
    renderRangeCal();
    positionRcEl();
    cal.classList.add('rc-open');
    rcIsOpen = true;
}

function closeRangeCal() {
    const cal = getRcEl();
    cal.classList.remove('rc-open');
    rcIsOpen = false;
}

function clearRangeState() {
    rangeStart = null;
    rangeEnd   = null;
    selectedDates = [];
    const inp  = document.getElementById('filterData');
    const disp = document.getElementById('selectedDatesDisplay');
    if (inp)  inp.value = '';
    if (disp) disp.innerHTML = '';
    if (rcIsOpen) renderRangeCal();
}

function buildRange(s, e) {
    const result = [];
    const cur = new Date(s + 'T00:00:00');
    const end = new Date(e + 'T00:00:00');
    while (cur <= end) {
        result.push(cur.toISOString().split('T')[0]);
        cur.setDate(cur.getDate() + 1);
    }
    return result;
}

function updateRangeInput() {
    const inp  = document.getElementById('filterData');
    const disp = document.getElementById('selectedDatesDisplay');
    if (!rangeStart) {
        if (inp)  inp.value = '';
        if (disp) disp.innerHTML = '';
        return;
    }
    if (!rangeEnd) {
        if (inp) inp.value = formatDate(rangeStart);
        if (disp) disp.innerHTML = '';
        return;
    }
    const label = rangeStart === rangeEnd
        ? formatDate(rangeStart)
        : `${formatDate(rangeStart)} → ${formatDate(rangeEnd)}`;
    if (inp)  inp.value = label;
    if (disp) disp.innerHTML =
        `<div class="date-tag">${label}` +
        `<button type="button" onclick="clearRangeState();applyFilters();">×</button></div>`;
}

function renderRangeCal() {
    const cal = getRcEl();

    const MONTHS = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
                    'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
    const WDAYS  = ['D','S','T','Q','Q','S','S'];

    const today = new Date(); today.setHours(0,0,0,0);
    const first = new Date(rcYear, rcMonth, 1).getDay();
    const total = new Date(rcYear, rcMonth + 1, 0).getDate();

    let cells = '';
    for (let i = 0; i < first; i++) cells += '<div class="rc-day rc-empty"></div>';

    for (let d = 1; d <= total; d++) {
        const ds = `${rcYear}-${String(rcMonth+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
        const dt = new Date(rcYear, rcMonth, d);
        let cls  = 'rc-day';
        if (dt.getTime() === today.getTime()) cls += ' rc-today';

        if (rangeStart && rangeEnd) {
            const s = new Date(rangeStart + 'T00:00:00');
            const e = new Date(rangeEnd   + 'T00:00:00');
            if      (ds === rangeStart)  cls += ' rc-start rc-range-left';
            else if (ds === rangeEnd)    cls += ' rc-end rc-range-right';
            else if (dt > s && dt < e)   cls += ' rc-in-range';
        } else if (rangeStart && ds === rangeStart) {
            cls += ' rc-start';
        }
        cells += `<div class="${cls}" data-date="${ds}">${d}</div>`;
    }

    const hint = !rangeStart ? 'Clique no 1º dia' : (!rangeEnd ? 'Agora clique no último' : '');

    cal.innerHTML =
        `<div class="rc-header">` +
            `<button class="rc-nav-btn" id="rcPrev">&#8249;</button>` +
            `<span class="rc-month-label">${MONTHS[rcMonth]} ${rcYear}</span>` +
            `<button class="rc-nav-btn" id="rcNext">&#8250;</button>` +
        `</div>` +
        `<div class="rc-grid">` +
            WDAYS.map(w => `<div class="rc-wday">${w}</div>`).join('') +
            cells +
        `</div>` +
        `<div class="rc-footer">` +
            `<span class="rc-hint">${hint}</span>` +
            `<button class="rc-clear-btn" id="rcClear">Limpar</button>` +
        `</div>`;

    cal.querySelector('#rcPrev').onclick = ev => {
        ev.stopPropagation();
        rcMonth--; if (rcMonth < 0) { rcMonth = 11; rcYear--; }
        renderRangeCal();
    };
    cal.querySelector('#rcNext').onclick = ev => {
        ev.stopPropagation();
        rcMonth++; if (rcMonth > 11) { rcMonth = 0; rcYear++; }
        renderRangeCal();
    };
    cal.querySelector('#rcClear').onclick = ev => {
        ev.stopPropagation();
        clearRangeState();
        applyFilters();
    };
    cal.querySelectorAll('.rc-day:not(.rc-empty)').forEach(cell => {
        cell.onclick = ev => {
            ev.stopPropagation();
            const ds = cell.dataset.date;
            if (!rangeStart || (rangeStart && rangeEnd)) {
                rangeStart = ds; rangeEnd = null;
            } else {
                rangeEnd = ds < rangeStart ? rangeStart : ds;
                if (ds < rangeStart) rangeStart = ds;
                selectedDates = buildRange(rangeStart, rangeEnd);
                updateRangeInput();
                applyFilters();
                setTimeout(closeRangeCal, 150);
            }
            renderRangeCal();
        };
    });
}

// Fechar ao clicar fora
document.addEventListener('click', ev => {
    if (!rcIsOpen) return;
    const cal = getRcEl();
    const btn = document.getElementById('openDatePicker');
    const inp = document.getElementById('filterData');
    if (!cal.contains(ev.target) && ev.target !== btn && ev.target !== inp) {
        closeRangeCal();
    }
}, true);

// Reposicionar ao rolar/redimensionar
window.addEventListener('scroll', () => { if (rcIsOpen) positionRcEl(); }, true);
window.addEventListener('resize', () => { if (rcIsOpen) positionRcEl(); });

function updateDateDisplay() { updateRangeInput(); }
function removeDate() { clearRangeState(); applyFilters(); }

// Tornar funções globais
window.editNotaFiscal  = editNotaFiscal;
window.editEntregaCD   = editEntregaCD;
window.toggleAcatada   = toggleAcatada;
window.confirmDelete   = confirmDelete;
window.removeDate      = removeDate;
window.clearRangeState = clearRangeState;
