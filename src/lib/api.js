export class ApiClient {
  #csrfToken = '';

  get csrfToken() {
    return this.#csrfToken;
  }

  set csrfToken(token) {
    this.#csrfToken = token || '';
  }

  async request(url, options = {}) {
    if (window.location.protocol === 'file:') {
      throw new Error('Start the server (node server.mjs) to use account features.');
    }

    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    if (this.#csrfToken) {
      headers['X-CSRF-Token'] = this.#csrfToken;
    }

    const res = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Request failed.');
    }
    return data;
  }

  async getSession() {
    if (window.location.protocol === 'file:') return null;
    try {
      const res = await fetch('/api/auth/me', { credentials: 'same-origin' });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  }

  login({ email, password }) {
    return this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  verifyLogin2FA({ challengeToken, code }) {
    return this.request('/api/auth/login/2fa', {
      method: 'POST',
      body: JSON.stringify({ challengeToken, code }),
    });
  }

  toggleTwoFactor(enabled) {
    return this.request('/api/auth/2fa/toggle', {
      method: 'POST',
      body: JSON.stringify({ enabled: Boolean(enabled) }),
    });
  }

  register({ fullName, affiliation, email, password }) {
    return this.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName, affiliation, email, password }),
    });
  }

  logout() {
    return this.request('/api/auth/logout', { method: 'POST', body: '{}' });
  }

  saveRegistration({ category, notes }) {
    return this.request('/api/registration', {
      method: 'POST',
      body: JSON.stringify({ category, notes }),
    });
  }

  submitAbstract(payload) {
    return this.request('/api/abstracts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  withdrawAbstract(id) {
    return this.request(`/api/abstracts/${id}`, { method: 'DELETE' });
  }

  sendVerificationCode() {
    return this.request('/api/auth/verify-email/send', { method: 'POST', body: '{}' });
  }

  confirmVerificationCode(code) {
    return this.request('/api/auth/verify-email/confirm', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  }
}
