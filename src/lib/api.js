/** Talks to the GC27 server. Only the full-stack edition contains this file. */
export class ApiClient {
  #csrfToken = '';

  async request(method, url, { body, headers = {} } = {}) {
    const isFile = body instanceof Blob;
    let res;
    try {
      res = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: {
          ...(body && !isFile ? { 'Content-Type': 'application/json' } : {}),
          ...(this.#csrfToken ? { 'X-CSRF-Token': this.#csrfToken } : {}),
          ...headers,
        },
        body: body && !isFile ? JSON.stringify(body) : body,
      });
    } catch {
      throw new Error('The server could not be reached. Check your connection and try again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = new Error(data.error || 'The request failed. Please try again.');
      error.status = res.status;
      throw error;
    }
    const portal = data.portal ?? data;
    if (typeof portal.csrfToken === 'string') this.#csrfToken = portal.csrfToken;
    if (portal.authenticated === false) this.#csrfToken = '';
    return data;
  }

  session() { return this.request('GET', '/api/auth/me'); }

  login(body) { return this.request('POST', '/api/auth/login', { body }); }

  verifyLogin(body) { return this.request('POST', '/api/auth/login/2fa', { body }); }

  register(body) { return this.request('POST', '/api/auth/register', { body }); }

  logout() { return this.request('POST', '/api/auth/logout'); }

  forgotPassword(body) { return this.request('POST', '/api/auth/password/forgot', { body }); }

  resetPassword(body) { return this.request('POST', '/api/auth/password/reset', { body }); }

  sendVerificationCode() { return this.request('POST', '/api/auth/verify-email/send'); }

  confirmEmail(code) { return this.request('POST', '/api/auth/verify-email/confirm', { body: { code } }); }

  saveRegistration(body) { return this.request('POST', '/api/registration', { body }); }

  cancelRegistration() { return this.request('DELETE', '/api/registration'); }

  saveAbstract(id, body) {
    return id ? this.request('PUT', `/api/abstracts/${id}`, { body }) : this.request('POST', '/api/abstracts', { body });
  }

  removeAbstract(id) { return this.request('DELETE', `/api/abstracts/${id}`); }

  uploadFile(id, file) {
    return this.request('PUT', `/api/abstracts/${id}/file`, {
      body: file,
      headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) },
    });
  }

  removeFile(id) { return this.request('DELETE', `/api/abstracts/${id}/file`); }
}
