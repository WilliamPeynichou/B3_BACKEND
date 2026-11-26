const API = '/api';
const store = {
  save(session) {
    localStorage.setItem('accessToken', session.accessToken);
    localStorage.setItem('refreshToken', session.refreshToken);
    localStorage.setItem('user', JSON.stringify(session.user));
  },
  clear() {
    ['accessToken', 'refreshToken', 'user'].forEach((key) => localStorage.removeItem(key));
  },
};

function showMessage(text, type) {
  const box = document.getElementById('authMessage');
  box.textContent = text;
  box.className = `message ${type}`;
  setTimeout(() => (box.className = 'message'), 5000);
}

function errorText(result, fallback) {
  const error = result && result.error;
  if (!error) return fallback;
  return error.fields && error.fields.length ? error.fields.map((f) => f.message).join(', ') : error.message;
}

async function post(path, body) {
  const response = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return response.status === 204 ? { success: true } : response.json();
}

function setupTabs() {
  const buttons = document.querySelectorAll('.tab-btn');
  const contents = document.querySelectorAll('.tab-content');
  buttons.forEach((button) =>
    button.addEventListener('click', () => {
      buttons.forEach((b) => b.classList.remove('active'));
      contents.forEach((c) => c.classList.remove('active'));
      button.classList.add('active');
      document.getElementById(`${button.dataset.tab}Tab`).classList.add('active');
      document.getElementById('authMessage').className = 'message';
    }),
  );
}

function setupLogin() {
  document.getElementById('loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    try {
      const result = await post('/auth/login', { email, password });
      if (!result.success) return showMessage(errorText(result, 'Erreur de connexion'), 'error');
      store.save(result.data);
      showMessage('Connexion réussie, redirection…', 'success');
      setTimeout(() => (window.location.href = 'index.html'), 600);
    } catch {
      showMessage('Serveur injoignable', 'error');
    }
  });
}

function setupRegister() {
  const form = document.getElementById('registerForm');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const body = {
      firstname: document.getElementById('registerFirstname').value.trim(),
      lastname: document.getElementById('registerLastname').value.trim(),
      email: document.getElementById('registerEmail').value.trim(),
      password: document.getElementById('registerPassword').value,
    };
    try {
      const result = await post('/auth/register', body);
      if (!result.success) return showMessage(errorText(result, "Erreur d'inscription"), 'error');
      store.save(result.data);
      showMessage('Inscription réussie, redirection…', 'success');
      setTimeout(() => (window.location.href = 'index.html'), 600);
    } catch {
      showMessage('Serveur injoignable', 'error');
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  if (localStorage.getItem('accessToken')) window.location.href = 'index.html';
  setupTabs();
  setupLogin();
  setupRegister();
});
