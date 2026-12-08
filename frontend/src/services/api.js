const API_BASE = import.meta.env.VITE_API_URL || '/api';

export async function apiFetch(path, options = {}) {
  const token = localStorage.getItem('ayni_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({
    ok: false,
    error: {
      title: 'Error de Red',
      message: 'No se pudo interpretar la respuesta del servidor.'
    }
  }));

  if (!response.ok || !data.ok) {
    const errObj = new Error(data.error?.message || 'Error en la operación');
    errObj.oraCode = data.error?.oraCode || null;
    errObj.domainCode = data.error?.domainCode || 'ERROR';
    errObj.title = data.error?.title || 'Error Operativo';
    errObj.status = response.status;
    throw errObj;
  }

  return data;
}

export const api = {
  get: (path, options = {}) => apiFetch(path, { method: 'GET', ...options }),
  post: (path, body, options = {}) =>
    apiFetch(path, {
      method: 'POST',
      body: JSON.stringify(body),
      ...options
    })
};
