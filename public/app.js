const API_URL = '/api/products';
const AUTH_URL = '/api/auth';

const session = {
  get access() {
    return localStorage.getItem('accessToken');
  },
  get refresh() {
    return localStorage.getItem('refreshToken');
  },
  save(data) {
    localStorage.setItem('accessToken', data.accessToken);
    localStorage.setItem('refreshToken', data.refreshToken);
    localStorage.setItem('user', JSON.stringify(data.user));
  },
  clear() {
    ['accessToken', 'refreshToken', 'user'].forEach((key) => localStorage.removeItem(key));
  },
};

const escapeHtml = (text) => {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
};

function showMessage(text, type) {
  const box = document.getElementById('message');
  box.textContent = text;
  box.className = `message ${type}`;
  setTimeout(() => (box.className = 'message'), 5000);
}

function errorText(result, fallback) {
  const error = result && result.error;
  if (!error) return fallback;
  return error.fields && error.fields.length ? error.fields.map((f) => f.message).join(', ') : error.message;
}

let refreshing = null;
async function refreshSession() {
  if (!session.refresh) return false;
  refreshing ??= fetch(`${AUTH_URL}/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: session.refresh }),
  })
    .then(async (response) => {
      if (!response.ok) return false;
      session.save((await response.json()).data);
      return true;
    })
    .catch(() => false)
    .finally(() => (refreshing = null));
  return refreshing;
}

async function authedFetch(url, options = {}) {
  const send = () => fetch(url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${session.access}` } });
  let response = await send();
  if (response.status === 401 && (await refreshSession())) response = await send();
  if (response.status === 401) {
    session.clear();
    window.location.href = 'auth.html';
  }
  return response;
}

function renderUser() {
  const box = document.getElementById('userInfo');
  const user = JSON.parse(localStorage.getItem('user') || 'null');
  if (session.access && user) {
    document.getElementById('userName').textContent = user.firstname || user.email;
  } else {
    box.innerHTML = '<a href="auth.html" class="btn-secondary">Se connecter</a>';
  }
  box.style.display = 'flex';
}

function setupLogout() {
  const button = document.getElementById('logoutBtn');
  if (!button) return;
  button.addEventListener('click', async () => {
    const refreshToken = session.refresh;
    session.clear();
    if (refreshToken) {
      await fetch(`${AUTH_URL}/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      }).catch(() => undefined);
    }
    window.location.href = 'auth.html';
  });
}

async function loadProducts() {
  const list = document.getElementById('productsList');
  try {
    const response = await fetch(`${API_URL}?limit=50`);
    const result = await response.json();
    if (!result.success) throw new Error(errorText(result, `HTTP ${response.status}`));
    displayProducts(result.data);
  } catch (error) {
    list.innerHTML = `<p class="empty">Erreur de chargement<br><small>${escapeHtml(error.message)}</small></p>`;
  }
}

function displayProducts(products) {
  const list = document.getElementById('productsList');
  if (products.length === 0) {
    list.innerHTML = '<p class="empty">Aucun produit disponible</p>';
    return;
  }
  list.innerHTML = products
    .map(
      (product) => `
        <div class="product-card">
          ${product.img ? `<img src="${encodeURI(product.img)}" alt="${escapeHtml(product.name)}" class="product-image">` : '<div class="product-image"></div>'}
          <div class="product-name">${escapeHtml(product.name)}</div>
          <div class="product-price">${Number(product.price).toFixed(2)} €</div>
        </div>`,
    )
    .join('');
}

function setupForm() {
  const form = document.getElementById('productForm');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!session.access) {
      window.location.href = 'auth.html';
      return;
    }
    const name = document.getElementById('name').value.trim();
    const price = document.getElementById('price').value;
    const file = document.getElementById('image').files[0];
    if (!name || price === '' || Number(price) < 0) return showMessage('Veuillez remplir tous les champs correctement', 'error');

    const body = new FormData();
    body.append('name', name);
    body.append('price', price);
    if (file) body.append('image', file);

    try {
      const response = await authedFetch(API_URL, { method: 'POST', body });
      const result = await response.json();
      if (!result.success) return showMessage(errorText(result, "Erreur lors de l'ajout"), 'error');
      showMessage('Produit ajouté avec succès !', 'success');
      form.reset();
      document.getElementById('imagePreview').innerHTML = '';
      loadProducts();
    } catch {
      showMessage('Serveur injoignable', 'error');
    }
  });
}

function setupImagePreview() {
  const input = document.getElementById('image');
  const preview = document.getElementById('imagePreview');
  input.addEventListener('change', () => {
    const file = input.files[0];
    preview.innerHTML = '';
    if (!file) return;
    const image = document.createElement('img');
    image.alt = 'Aperçu';
    image.src = URL.createObjectURL(file);
    preview.appendChild(image);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  renderUser();
  loadProducts();
  setupForm();
  setupImagePreview();
  setupLogout();
});
