export function getAuthHeaders(extra = {}) {
  const token = localStorage.getItem('foodbridgeToken');
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

export async function apiJson(url, options = {}) {
  const { headers = {}, body, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const res = await fetch(url, {
    ...rest,
    body,
    headers: getAuthHeaders({
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    }),
  });

  const data = await res.json().catch(() => null);
  if (res.status === 401 && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('foodbridge:auth-expired'));
  }
  if (!res.ok) {
    const errMsg =
      data?.error || data?.message || `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data;
}

export async function uploadFoodImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  return apiJson('/api/uploads/food-image', {
    method: 'POST',
    body: formData,
  });
}

export function exportRowsToCsv(filename, headers, rows) {
  const escape = (val) => {
    const str = val == null ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
